import {
  Address,
  Asset,
  Networks,
  Keypair,
  TransactionBuilder,
  rpc,
  scValToNative,
  type xdr,
} from "@stellar/stellar-sdk";
export const networkPassphrase = Networks.TESTNET;
export const chain = new rpc.Server("https://soroban-testnet.stellar.org");
export const native = new Address(Asset.native().contractId(networkPassphrase));
export const wait = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));
export async function fund(k: Keypair) {
  const r = await fetch(
    "https://friendbot.stellar.org/?addr=" + k.publicKey(),
    { signal: AbortSignal.timeout(30000) },
  );
  if (!r.ok) throw Error("Friendbot returned " + r.status);
  for (let i = 0; i < 12; i++) {
    try {
      return await chain.getAccount(k.publicKey());
    } catch {
      await wait(1000);
    }
  }
  throw Error("Funding pending");
}
export async function send(
  k: Keypair,
  op: xdr.Operation,
  expectedSeq?: bigint,
) {
  const a = await chain.getAccount(k.publicKey());
  if (expectedSeq !== undefined && expectedSeq !== BigInt(a.sequenceNumber()))
    throw Error("conflict");
  const raw = new TransactionBuilder(a, { fee: "10000", networkPassphrase })
    .addOperation(op)
    .setTimeout(180)
    .build();
  const tx = await chain.prepareTransaction(raw);
  tx.sign(k);
  const sent = await chain.sendTransaction(tx);
  if (!["PENDING", "DUPLICATE"].includes(sent.status))
    throw Error(
      "Send failed " + sent.status + " " + sent.errorResult?.result.type,
    );
  for (let i = 0; i < 45; i++) {
    await wait(1100);
    const r = await chain.getTransaction(sent.hash);
    if (r.status === "SUCCESS")
      return {
        hash: sent.hash,
        result: r.returnValue ? scValToNative(r.returnValue) : null,
      };
    if (r.status === "FAILED") throw Error("Ledger rejected " + sent.hash);
  }
  throw Error("Pending transaction " + sent.hash);
}
