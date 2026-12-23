import assert from "node:assert/strict";
import { pack, unpack } from "../lib/backup";
import { randomBytes } from "node:crypto";
const origin = process.env.ORBIT_URL || "http://127.0.0.1:3000";
async function call(
  path: string,
  body: object,
  cookie = "",
  expected = 200,
  source = origin,
) {
  const r = await fetch(origin + "/api/" + path, {
    method: "POST",
    headers: {
      cookie,
      origin: source,
      "content-type": "application/json",
      "x-orbit-recovery": "1",
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, expected);
  return {
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0] || cookie,
  };
}
async function run() {
  const initial = await call("orbit", { action: "refresh" });
  await call(
    "recovery",
    { action: "backup" },
    initial.cookie,
    400,
    "https://example.org",
  );
  const { data } = await call("recovery", { action: "backup" }, initial.cookie);
  assert(!data.capsule.includes(initial.cookie.split("=")[1]));
  const pw = randomBytes(20).toString("hex");
  const saved = await pack(data.capsule, pw);
  await call(
    "recovery",
    { action: "restore", capsule: data.capsule.slice(2) },
    "",
    400,
  );
  const restored = await call("recovery", {
    action: "restore",
    capsule: await unpack(saved, pw),
  });
  const result = await call("orbit", { action: "refresh" }, restored.cookie);
  assert(result.data.owner === initial.data.owner);
  console.log(
    "Recovered the account across sessions. Invalid origin and tampered backups rejected.",
  );
}
run().catch(() => {
  console.error("Recovery check failed");
  process.exitCode = 1;
});
