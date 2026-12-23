import { strict as assert } from "node:assert";
import { horizon, history } from "../lib/ledger";
import deployment from "../lib/deployment.json";
import proof from "../lib/proof.json";

async function verify() {
  const [deploy, payment, ops, events] = await Promise.all([
    horizon("transactions/" + deployment.deployment),
    horizon("transactions/" + proof.payout),
    horizon("transactions/" + proof.payout + "/operations"),
    history(proof.owner),
  ]);
  assert.ok(deploy?.successful);
  assert.ok(payment?.successful && payment.fee_bump_transaction);
  assert.equal(payment.fee_account, proof.owner);
  const records = ops._embedded.records;
  assert.deepEqual(
    records.map((o: { type: string }) => o.type),
    [
      "begin_sponsoring_future_reserves",
      "create_account",
      "end_sponsoring_future_reserves",
      "payment",
    ],
  );
  assert.equal(records[1].starting_balance, "0.0000000");
  assert.equal(records[3].to, proof.worker);
  assert.equal(records[3].amount, "1.2500000");
  for (const action of ["reclaim", "settle", "pay"]) {
    const hash =
      action === "reclaim"
        ? proof.reclaim
        : action === "settle"
          ? proof.settlement
          : proof.payout;
    assert(events.some((e) => e.action === action && e.hash === hash));
  }
  console.log(
    "Confirmed deployment, sponsorship, payment, settlement and reclaim on Stellar Testnet.",
  );
}
verify().catch((e) => {
  console.error(e.message.slice(0, 240));
  process.exitCode = 1;
});
