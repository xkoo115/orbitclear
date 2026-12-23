import { Keypair } from "@stellar/stellar-sdk";
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { Workspace, horizon, u32, demoUrl } from "../lib/ledger";
import { fund, wait, chain } from "../lib/network";
async function test() {
  const ws = new Workspace(Keypair.random(), Keypair.random());
  const owner = ws.owner.publicKey(),
    worker = ws.worker.publicKey();
  await fund(ws.owner);
  assert.equal(await horizon("accounts/" + worker), null);
  console.log("New worker 404", worker);
  const demo = await ws.demo();
  const start = Date.now();
  const rows = await ws.list();
  console.log(demo, rows);
  assert.equal(rows[0].status, "Submitted");
  assert.equal(await ws.score(), 0);
  try {
    await ws.claim(3);
    throw Error("Unexpected success");
  } catch (e: any) {
    console.log(e.message.slice(0, 350));
    assert.match(
      e.message,
      /tier locked|InvalidAction|UnreachableCodeReached|InvalidAction|Error\(WasmVm/,
    );
  }
  const started = Date.now();
  const receipt = await ws.pay(rows[0]);
  const elapsed = Date.now() - started;
  console.log(receipt);
  const account = await horizon("accounts/" + worker);
  assert.equal(account.num_sponsored, 2);
  assert.equal(
    account.balances.find((b: any) => b.asset_type === "native").balance,
    "25.0000000",
  );
  const payment = await horizon("transactions/" + receipt.payout);
  assert.equal(payment.fee_account, owner);
  assert.ok(payment.fee_bump_transaction);
  assert.equal(await ws.score(), 1);
  const unlock = await ws.claim(3);
  const before = await horizon("accounts/" + owner);
  console.log("Tier unlocked", unlock.hash);
  await wait(Math.max(0, 65000 - (Date.now() - start)));
  const reclaim = await ws.write("reclaim", u32(2));
  const after = await horizon("accounts/" + owner);
  const tx = await horizon("transactions/" + reclaim.hash);
  const net =
    Math.round(
      1e7 *
        (Number(after.balances[0].balance) -
          Number(before.balances[0].balance)),
    ) + Number(tx.fee_charged);
  assert.equal(net, 180000000);
  const states = (await ws.list()).map((j) => j.status);
  assert.deepEqual(states, ["Paid", "Reclaimed", "Claimed"]);
  const ops = await horizon("transactions/" + receipt.payout + "/operations");
  assert.deepEqual(
    ops._embedded.records.map((v: any) => v.type),
    [
      "begin_sponsoring_future_reserves",
      "create_account",
      "end_sponsoring_future_reserves",
      "payment",
    ],
  );
  const batch = await ws.create(2, 420000000, 14400, 0);
  const claim = await ws.claim(4);
  const submission = await ws.submit(4, demoUrl);
  const extra = await ws.create(1, 320000000, 7200, 0);
  const snapshot = await ws.list();
  const proof = {
    elapsed,
    snapshot,
    batch: batch.hash,
    claim: claim.hash,
    submission: submission.hash,
    extra: extra.hash,
    owner,
    worker,
    demo: demo.hash,
    ...receipt,
    unlock: unlock.hash,
    reclaim: reclaim.hash,
    states,
    refundedStroops: net,
    ledger: (await chain.getLatestLedger()).sequence,
  };
  console.log(proof);
  writeFileSync("lib/proof.json", JSON.stringify(proof, null, 2) + "\n");
}
test().catch((e) => {
  console.error(
    e.message.slice(0, 600),
    e.stack
      .split("\n")
      .filter((s: string) => s.includes(" at "))
      .slice(0, 5),
  );
  process.exitCode = 1;
});
