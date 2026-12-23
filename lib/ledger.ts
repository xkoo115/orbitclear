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
export const demoUrl = "https://stellar.org/learn";
export const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export type Job = {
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
    .addMemo(Memo.text("OrbitClear #" + id))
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
  write(method: string, ...args: xdr.ScVal[]) {
    return send(this.owner, this.op(method, ...args));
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
    const rows = await this.view("list");
    return rows.map((j: any, i: number) => ({
      id: i + 1,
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
  create(units: number, amount: number, ttl: number, tier: number) {
    return this.write(
      "create",
      u32(units),
      val(BigInt(amount), { type: "i128" }),
      val(BigInt(ttl), { type: "u64" }),
      u32(tier),
    );
  }
  claim(id: number) {
    return this.write("claim", u32(id), addr(this.worker.publicKey()));
  }
  submit(id: number, link: string) {
    return this.write(
      "submit",
      u32(id),
      addr(this.worker.publicKey()),
      val(digest(link)),
    );
  }
  demo() {
    return this.write(
      "demo",
      addr(this.worker.publicKey()),
      val(digest(demoUrl)),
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
          await this.write("reserve", u32(job.id), val(outer.hash()))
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
          u32(job.id),
          val(Buffer.from(hash, "hex")),
        );
        return { reservation, payout: hash, settlement: settlement.hash };
      }
      await wait(1200);
    }
    throw Error("Receipt pending");
  }
}
