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

import { access, invite, seal, open } from "../lib/access";
import { locales, words, translator, duration } from "../lib/i18n";
import { randomBytes } from "node:crypto";
test("grants are signed for one role and workspace", () => {
  const sid = randomBytes(32).toString("hex");
  const owner = access(sid, "");
  const grant = invite(owner.workspace, "worker");
  assert.throws(() => access(sid, grant));
  assert.throws(() => access("second", grant.replace("worker", "auditor")));
  assert.throws(() => access("second", grant + "x"));
  const w = access("second", grant);
  assert.equal(w.role, "worker");
  assert.equal(w.workspace, owner.workspace);
  assert.notEqual(w.participant, owner.participant);
  assert.equal(
    access("third", invite(owner.workspace, "auditor")).role,
    "auditor",
  );
});
test("encrypted metadata is bound to a workspace and purpose", () => {
  const v = seal("space", "delivery:1", "https://stellar.org/");
  assert.equal(open("space", "delivery:1", v), "https://stellar.org/");
  assert.throws(() => open("space", "delivery:2", v));
  assert.throws(() => open("other", "delivery:1", v));
});
test("every language covers all actions, states and errors", () => {
  assert.equal(locales[0], "en");
  assert.equal(locales.length, 12);
  for (const strings of Object.values(words)) {
    assert.equal(strings.length, locales.length);
    assert.ok(strings.every((s) => s.trim().length));
  }
  for (const locale of locales) {
    assert.ok(translator(locale)("create"));
    assert.ok(duration(60, locale));
  }
});
import { pack, unpack } from "../lib/backup";
test("backup requires both file and passphrase, rejects modification", async () => {
  const pw = randomBytes(20).toString("base64");
  const capsule = randomBytes(115).toString("base64url");
  const file = await pack(capsule, pw);
  assert.equal(await unpack(file, pw), capsule);
  await assert.rejects(unpack(file, pw + "x"));
  file[50] ^= 1;
  await assert.rejects(unpack(file, pw));
  await assert.rejects(pack(capsule, "short"));
});
