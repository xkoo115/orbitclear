import { strict as assert } from "node:assert";
const origin = process.env.ORBIT_URL || "http://127.0.0.1:3000";
let cookie = "";
async function action(action: string, fields: object = {}) {
  const r = await fetch(origin + "/api/orbit", {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({ action, index: 0, ...fields }),
  });
  if (!r.ok) {
    console.error(action, r.status, (await r.text()).slice(0, 150));
    throw new Error("Request failed");
  }
  cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
  const data = await r.json();
  console.log(
    action,
    data.jobs.map((j: { status: string }) => j.status),
    data.score,
    data.balance,
  );
  return data;
}
async function test() {
  const start = await action("create", {
    units: 2,
    cents: 125,
    ttl: 3600,
    tier: 0,
  });
  assert.equal(start.jobs.length, 2);
  assert.equal(start.balance, 0);
  const { first: id } = start;
  await action("claim", { id });
  await action("submit", { id, url: "https://stellar.org/learn" });
  const paid = await action("pay", { id });
  assert.equal(paid.balance, 1.25);
  assert.equal(paid.score, 1);
  const duplicate = await fetch(origin + "/api/orbit", {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({ action: "pay", id }),
  });
  assert.equal(duplicate.status, 400);
  const check = await action("refresh");
  assert.equal(check.balance, 1.25);
  const next = await action("refresh", { index: 1 });
  assert.equal(next.balance, 0);
  assert.notEqual(next.worker, paid.worker);
}
test().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
