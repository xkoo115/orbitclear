import test from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { batch, link } from "../lib/validate";
import { envelope, hex } from "../lib/ledger";
test("bounds and integer stroops", () => {
  const form = { units: 2, cents: 123, ttl: 60, tier: 0 };
  assert.deepEqual(batch(form), [2, 12300000, 60, 0]);
  for (const invalid of [
    { units: -1 },
    { units: 9 },
    { cents: 0.01 },
    { ttl: 30 },
    { tier: 2 },
  ])
    assert.throws(() => batch({ ...form, ...invalid }));
});
test("delivery must be a public HTTPS URL without credentials", () => {
  assert.equal(link("https://example.com"), "https://example.com");
  for (const u of [
    "http://example.com",
    "javascript:alert(1)",
    "https://a:b@example.com",
  ])
    assert.throws(() => link(u));
});
test("fresh worker signs sponsorship and retries produce the same fee bump", () => {
  const owner = Keypair.random(),
    worker = Keypair.random();
  const build = (fresh = true) =>
    envelope(owner, worker, 3n, 1, 250000000, fresh);
  const tx = build();
  assert.equal(tx.feeSource, owner.publicKey());
  assert.equal(tx.innerTransaction.signatures.length, 2);
  assert.deepEqual(
    tx.innerTransaction.operations.map((x) => x.type),
    [
      "beginSponsoringFutureReserves",
      "createAccount",
      "endSponsoringFutureReserves",
      "payment",
    ],
  );
  assert.equal(hex(tx.hash()), hex(build().hash()));
  assert.deepEqual(
    build(false).innerTransaction.operations.map((x) => x.type),
    ["payment"],
  );
});
