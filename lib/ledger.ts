import {
  Account,
  Address,
  Asset,
  Contract,
  Keypair,
  Memo,
  Operation,
  TransactionBuilder,
  nativeToScVal as val,
  scValToNative,
  rpc,
  type xdr,
} from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import { chain, networkPassphrase, send, wait } from "./network";
import deployment from "./deployment.json";
const escrow = new Contract(deployment.contract);
export const addr = (key: string) => new Address(key).toScVal();
export const u32 = (n: number) => val(n, { type: "u32" });
export const digest = (text: string) =>
  createHash("sha256").update(text).digest();

export const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export type Job = {
  brief: Uint8Array;
  link: Uint8Array | null;
  participant: string | null;
  id: number;
  status: "Open" | "Claimed" | "Submitted" | "Paying" | "Paid" | "Reclaimed";
  worker: string | null;
  until: number;
  ttl: number;
  tier: number;
  amount: number;
  delivery: string | null;
  payout: string | null;
};
export async function horizon(path: string) {
  const r = await fetch("https://horizon-testnet.stellar.org/" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw Error("Horizon unavailable " + r.status);
  return r.json();
}
export function envelope(
  sponsor: Keypair,
  worker: Keypair,
  seq: bigint,
  id: number,
  amount: number,
  fresh: boolean,
) {
  const destination = worker.publicKey();
  const builder = new TransactionBuilder(
    new Account(sponsor.publicKey(), String(seq)),
    { fee: "1000", networkPassphrase },
  );
  if (fresh)
    builder
      .addOperation(
        Operation.beginSponsoringFutureReserves({ sponsoredId: destination }),
      )
      .addOperation(
        Operation.createAccount({ destination, startingBalance: "0" }),
      )
      .addOperation(
        Operation.endSponsoringFutureReserves({ source: destination }),
      );
  const tx = builder
    .addMemo(Memo.text("oc:pay:" + id))
    .addOperation(
      Operation.payment({
        destination,
        asset: Asset.native(),
        amount: (amount / 1e7).toFixed(7),
      }),
    )
    .setTimeout(0)
    .build();
  tx.sign(sponsor);
  if (fresh) tx.sign(worker);
  const outer = TransactionBuilder.buildFeeBumpTransaction(
    sponsor,
    "10000",
    tx,
    networkPassphrase,
  );
  outer.sign(sponsor);
  return outer;
}
export class Workspace {
  constructor(
    public owner: Keypair,
    public worker: Keypair,
  ) {}
  op(method: string, ...args: xdr.ScVal[]) {
    return escrow.call(method, addr(this.owner.publicKey()), ...args);
  }
  write(method: string, id: number, ...args: xdr.ScVal[]) {
    return send(this.owner, this.op(method, u32(id), ...args));
  }
  async view(method: string, ...args: xdr.ScVal[]) {
    const a = new Account(this.owner.publicKey(), "0");
    const tx = new TransactionBuilder(a, { fee: "100", networkPassphrase })
      .addOperation(this.op(method, ...args))
      .setTimeout(120)
      .build();
    const r = await chain.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(r) || !r.result)
      throw Error("Cannot read " + method);
    return scValToNative(r.result.retval);
  }
  async list(): Promise<Job[]> {
    const count = Number(await this.view("size"));
    const pages = await Promise.all(
      Array.from({ length: Math.ceil(count / 8) }, (_, i) =>
        this.view("list", u32(1 + i * 8)),
      ),
    );
    const rows = pages.flat();
    if (rows.length !== count) throw Error("conflict");
    return rows.map((j: any, i: number) => ({
      id: i + 1,
      brief: j.brief,
      link: j.link ?? null,
      participant: j.participant ? hex(j.participant) : null,
      status: j.status[0],
      worker: j.worker ?? null,
      until: Number(j.until),
      ttl: Number(j.ttl),
      tier: j.tier,
      amount: Number(j.reward),
      delivery: j.delivery ? hex(j.delivery) : null,
      payout: j.payout ? hex(j.payout) : null,
    }));
  }
  score() {
    return this.view("score", addr(this.worker.publicKey()));
  }
  create(
    units: number,
    amount: number,
    ttl: number,
    tier: number,
    brief: Buffer,
    first: number,
  ) {
    return send(
      this.owner,
      this.op(
        "create",
        u32(units),
        val(BigInt(amount), { type: "i128" }),
        val(BigInt(ttl), { type: "u64" }),
        u32(tier),
        val(brief),
        u32(first),
      ),
    );
  }
  claim(id: number, participant: string) {
    return this.write(
      "claim",
      id,
      addr(this.worker.publicKey()),
      val(Buffer.from(participant, "hex")),
    );
  }
  submit(id: number, url: string, encrypted: Buffer) {
    return this.write(
      "submit",
      id,
      addr(this.worker.publicKey()),
      val(digest(url)),
      val(encrypted),
    );
  }
  async pay(job: Job) {
    if (
      job.worker !== this.worker.publicKey() ||
      !["Submitted", "Paying"].includes(job.status)
    )
      throw Error("Not payable");
    const address = this.owner.publicKey();
    let hash = job.payout;
    let reservation: string | undefined;
    // Use the next sequence after reserve. On a retry never sign for a different hash.
    if (
      !hash ||
      ((await chain.getTransaction(hash)).status === "NOT_FOUND" &&
        !(await horizon("transactions/" + hash)))
    ) {
      const [a, existing] = await Promise.all([
        chain.getAccount(address),
        horizon("accounts/" + job.worker),
      ]);
      const seq = BigInt(a.sequenceNumber()) + (hash ? 0n : 1n);
      const outer = envelope(
        this.owner,
        this.worker,
        seq,
        job.id,
        job.amount,
        !existing,
      );
      const expected = hex(outer.hash());
      if (!hash) {
        reservation = (
          await send(
            this.owner,
            this.op("reserve", u32(job.id), val(outer.hash())),
            seq - 1n,
          )
        ).hash;
        hash = expected;
      }
      if (hash !== expected) throw Error("Receipt mismatch");
      const result = await chain.sendTransaction(outer);
      if (!["PENDING", "DUPLICATE"].includes(result.status))
        throw Error("Payout pending verification " + result.status);
    }
    for (let n = 0; n < 36; n++) {
      const result = await chain.getTransaction(hash);
      if (result.status === "FAILED") throw Error("Payout failed");
      if (
        result.status === "SUCCESS" ||
        (n % 6 === 5 && (await horizon("transactions/" + hash))?.successful)
      ) {
        const settlement = await this.write(
          "settle",
          job.id,
          val(Buffer.from(hash, "hex")),
        );
        return { reservation, payout: hash, settlement: settlement.hash };
      }
      await wait(1200);
    }
    throw Error("Receipt pending");
  }
}

export type Receipt = {
  id: number;
  units: number;
  action: string;
  hash: string;
  at: number;
};
export async function history(pub: string): Promise<Receipt[]> {
  const items: Receipt[] = [];
  let cursor = "";
  for (let page = 0; page < 5; page++) {
    const data = await horizon(
      "accounts/" + pub + "/transactions?order=desc&limit=100" + cursor,
    );
    const list = data?._embedded?.records ?? [];
    for (const row of list) {
      if (!row.successful || row.source_account !== pub) continue;
      const at = Date.parse(row.created_at),
        hash = row.hash;
      const m = /^oc:pay:(\d+)$/.exec(row.memo);
      if (m && row.fee_bump_transaction) {
        items.push({ action: "pay", id: Number(m[1]), hash, at, units: 1 });
        continue;
      }
      const tx = TransactionBuilder.fromXDR(
        row.envelope_xdr,
        networkPassphrase,
      );
      const op = tx.operations[0];
      if (
        op?.type !== "invokeHostFunction" ||
        op.func.type !== "hostFunctionTypeInvokeContract"
      )
        continue;
      const call = op.func.value;
      if (
        Address.fromScAddress(call.contractAddress).toString() !==
        deployment.contract
      )
        continue;
      const action = Buffer.from(call.functionName.bytes).toString();
      if (
        ![
          "create",
          "claim",
          "submit",
          "reserve",
          "settle",
          "reopen",
          "reclaim",
          "cancel",
        ].includes(action)
      )
        continue;
      const id = Number(scValToNative(call.args[action === "create" ? 6 : 1]));
      const units =
        action === "create" ? Number(scValToNative(call.args[1])) : 1;
      items.push({ id, units, action, hash, at });
    }
    if (list.length < 100) break;
    cursor = "&cursor=" + list[list.length - 1].paging_token;
  }
  return items;
}
