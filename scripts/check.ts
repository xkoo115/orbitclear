import assert from "node:assert/strict";
import deployment from "../lib/deployment.json";
const origin = process.env.ORBIT_URL || "https://orbitclear-phi.vercel.app";
async function run() {
  const [home, health, api] = await Promise.all([
    fetch(origin, { signal: AbortSignal.timeout(20000) }),
    fetch(origin + "/api/health", { signal: AbortSignal.timeout(30000) }),
    fetch(origin + "/api/orbit", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "refresh" }),
      signal: AbortSignal.timeout(30000),
    }),
  ]);
  assert(home.ok && health.ok && api.ok);
  assert.match(await home.text(), /OrbitClear/);
  const status = await health.json(),
    empty = await api.json();
  assert.equal(status.ok, true);
  assert.equal(status.network, "testnet");
  assert.equal(status.contract, deployment.contract);
  assert.equal(empty.role, "client");
  assert.equal(empty.jobs.length, 0);
  console.log(
    "Online, contract hash verified, new workspace empty. Ledger",
    status.ledger,
  );
}
run().catch(() => {
  console.error("Health check failed");
  process.exitCode = 1;
});
