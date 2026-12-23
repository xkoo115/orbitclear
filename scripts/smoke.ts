import { strict as assert } from "node:assert";
import { horizon } from "../lib/ledger";
import { wait } from "../lib/network";
import type { Board } from "../lib/presentation";
const origin = process.env.ORBIT_URL || "http://127.0.0.1:3000";
function session(token?: string) {
  let cookie = "";
  return async (
    action: string,
    fields: object = {},
    expected = 200,
  ): Promise<Board & { token: string }> => {
    const r = await fetch(origin + "/api/orbit", {
      method: "POST",
      headers: {
        origin,
        cookie,
        connection: "close",
        "content-type": "application/json",
      },
      body: JSON.stringify({ action, token, ...fields }),
    });
    const data = await r.json();
    console.log(
      action,
      r.status,
      data.error ||
        data.jobs?.map((j: { status: string }) => j.status).join(",") ||
        "",
    );
    assert.equal(r.status, expected);
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return data;
  };
}
async function verify() {
  const owner = session();
  const start = await owner("refresh");
  assert.equal(start.jobs.length, 0);
  const task = {
    units: 2,
    cents: 125,
    ttl: 60,
    tier: 0,
    first: 1,
    name: "Escrow verification",
    details: "Check public transaction receipts.",
  };
  const funded = await owner("create", task);
  assert.equal(funded.jobs.length, 2);
  assert.ok(funded.events.length);
  await owner("create", task, 409);
  await owner("create", {
    ...task,
    first: 3,
    units: 1,
    ttl: 3600,
    tier: 1,
    cents: 400,
  });
  const link = (await owner("invite", { role: "worker" })).token;
  const worker = session(link),
    other = session(link);
  const audit = session((await owner("invite", { role: "auditor" })).token);
  const first = await worker("refresh");
  assert.equal(first.role, "worker");
  assert.equal(first.jobs[0].name, task.name);
  assert.equal(await horizon("accounts/" + first.worker), null);
  await other("refresh");
  await audit("refresh");
  await audit("pay", { id: 1 }, 403);
  await worker("invite", { role: "auditor" }, 403);
  await worker("claim", { id: 3 }, 403);
  await owner("claim", { id: 1 }, 403);
  await worker("claim", { id: 1 });
  const url = origin + "/";
  await other("submit", { id: 1, url }, 403);
  const sent = await worker("submit", { id: 1, url: "https://stellar.org/" });
  assert.equal(sent.jobs[0].url, "https://stellar.org/");
  assert.equal((await audit("refresh")).jobs[0].url, undefined);
  assert.equal((await other("refresh")).jobs[0].url, undefined);
  assert.equal((await owner("refresh")).jobs[0].url, "https://stellar.org/");
  await worker("claim", { id: 2 });
  const startTime = Date.now();
  const paid = await owner("pay", { id: 1 });
  assert.equal(paid.jobs[0].status, "Paid");
  const paidWorker = await worker("refresh");
  assert.equal(paidWorker.balance, 1.25);
  assert.equal(paidWorker.score, 1);
  await owner("pay", { id: 1 }, 409);
  await worker("claim", { id: 3 });
  const before = await horizon("accounts/" + start.owner);
  // No reclaim request is sent. Only the server workflow can return this assignment.
  let returned: Board | undefined;
  for (let attempt = 0; attempt < 12; attempt++) {
    await wait(
      attempt === 0 ? Math.max(0, 66000 - (Date.now() - startTime)) : 10000,
    );
    returned = await audit("refresh");
    if (
      returned.jobs[1].status === "Reclaimed" &&
      returned.events.some((e) => e.action === "reclaim")
    )
      break;
  }
  if (!returned || returned.jobs[1].status !== "Reclaimed")
    throw Error("Background reclaim timeout");
  const receipt = returned.events.find((e) => e.action === "reclaim")!;
  const tx = await horizon("transactions/" + receipt.hash);
  const after = await horizon("accounts/" + start.owner);
  const refund =
    Math.round(
      1e7 *
        (Number(after.balances[0].balance) -
          Number(before.balances[0].balance)),
    ) + Number(tx.fee_charged);
  assert.equal(refund, 12500000);
  assert.equal((await audit("refresh")).jobs[1].status, "Reclaimed");
  console.log(
    JSON.stringify({
      owner: start.owner,
      worker: first.worker,
      payout: paid.jobs[0].payout,
      reclaim: receipt.hash,
      events: returned.events,
    }),
  );
  await owner("reopen", { id: 2 });
  await owner("cancel", { id: 2 });
}
verify().catch((e) => {
  console.error(e.message.slice(0, 180), e.cause?.code);
  process.exitCode = 1;
});
