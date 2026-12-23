import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomBytes } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import { Workspace, horizon, u32 } from "../../../lib/ledger";
import { fund } from "../../../lib/network";
import { batch, numberIn, link } from "../../../lib/validate";
export const maxDuration = 120;
const secret =
  process.env.ORBIT_SESSION_KEY ||
  (process.env.VERCEL ? "" : randomBytes(32).toString("hex"));
const locks = new Set<string>();
const error = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });
export async function POST(r: NextRequest) {
  if (!secret || secret.length < 32)
    return error("Session configuration required", 503);
  if (
    !r.headers.get("content-type")?.startsWith("application/json") ||
    Number(r.headers.get("content-length")) > 4096 ||
    r.headers.get("sec-fetch-site") === "cross-site" ||
    (r.headers.get("origin") &&
      new URL(r.headers.get("origin")!).host !== r.headers.get("host"))
  )
    return error("Request denied", 403);
  const previous = r.cookies.get("orbit")?.value;
  const session =
    previous && /^[a-f0-9]{64}$/.test(previous)
      ? previous
      : randomBytes(32).toString("hex");
  const key = (label: string) =>
    Keypair.fromRawEd25519Seed(
      createHmac("sha256", secret)
        .update(session + ":" + label)
        .digest(),
    );
  const owner = key("client");
  const pub = owner.publicKey();
  if (locks.has(pub))
    return error("Transaction in progress. Refresh shortly.", 409);
  locks.add(pub);
  try {
    const b = await r.json();
    const index = numberIn(b.index ?? 0, 0, 99);
    const ws = new Workspace(owner, key("worker" + index));
    const worker = ws.worker.publicKey();
    const action = b.action;
    if (
      ![
        "refresh",
        "demo",
        "create",
        "claim",
        "submit",
        "reclaim",
        "pay",
        "reopen",
      ].includes(action)
    )
      return error("Unknown request");
    if (action === "create") batch(b);
    if (action === "submit") link(b.url);
    if (!previous && action !== "demo" && action !== "create")
      return error("Start a new workspace to continue.", 401);
    const events: { label: string; hash: string; id: number; ms?: number }[] =
      [];
    let first = 0;
    if (action !== "refresh") {
      const rows = await ws.list();
      const pending = rows.find((j) => j.status === "Paying");
      if (pending && (action !== "pay" || pending.id !== b.id))
        return error("Finish the pending payout first.");
      if (action === "demo" || action === "create") {
        if (!rows.length && !(await horizon("accounts/" + pub)))
          await fund(owner);
        if (rows.length + (action === "demo" ? 3 : b.units) > 40)
          return error("This workspace has reached its 40 task limit.");
        const receipt =
          action === "demo" ? await ws.demo() : await ws.create(...batch(b));
        first = Number(receipt.result);
        events.push({
          label: action === "demo" ? "Guided demo funded" : "Batch funded",
          hash: receipt.hash,
          id: first,
        });
      } else {
        const id = numberIn(b.id, 1, 40);
        const job = rows.find((j) => j.id === id);
        if (!job) return error("Task not found");
        if (action === "pay") {
          const started = Date.now();
          const p = await ws.pay(job);
          if (p.reservation)
            events.push({ label: "Payout reserved", hash: p.reservation, id });
          events.push(
            { label: "Sponsored payout", hash: p.payout, id },
            {
              label: "Credit issued",
              hash: p.settlement,
              id,
              ms: Date.now() - started,
            },
          );
        } else {
          if (action === "claim" && job.tier > (await ws.score()))
            return error("Complete a Tier 0 task to unlock this task.");
          const receipt =
            action === "submit"
              ? await ws.submit(id, link(b.url))
              : action === "claim"
                ? await ws.claim(id)
                : await ws.write(action, u32(id));
          const label =
            action === "submit"
              ? "Work submitted"
              : action === "claim"
                ? "Task claimed"
                : action === "reclaim"
                  ? "Funds reclaimed"
                  : "Task reopened";
          events.push({ label, hash: receipt.hash, id });
        }
      }
    }
    const [jobs, score, acct] = await Promise.all([
      ws.list(),
      ws.score(),
      horizon("accounts/" + worker),
    ]);
    const balance = Number(
      acct?.balances.find(
        (v: { asset_type: string }) => v.asset_type === "native",
      )?.balance ?? 0,
    );
    const resp = NextResponse.json(
      { owner: pub, worker, jobs, score, balance, events, first, index },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    if (!previous)
      resp.cookies.set("orbit", session, {
        httpOnly: true,
        secure: !!process.env.VERCEL,
        sameSite: "strict",
        maxAge: 604800,
        path: "/",
      });
    return resp;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (
      /^(Invalid input|Use an HTTPS link|Use a public link|Friendbot returned \d+|Not payable|Receipt mismatch)$/.test(
        msg,
      )
    )
      return error(msg);
    return error(
      "Could not confirm this action on Testnet. Refresh to check the ledger before retrying.",
      502,
    );
  } finally {
    locks.delete(pub);
  }
}
