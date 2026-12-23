import { start } from "workflow/api";
import { guardEscrow } from "../../../workflows/escrow";
import { issueTicket } from "../../../lib/maintenance";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { Workspace, horizon, history, hex, digest } from "../../../lib/ledger";
import { account, access, invite, open, seal } from "../../../lib/access";
import { fund } from "../../../lib/network";
import { batch, link, numberIn } from "../../../lib/validate";

export const maxDuration = 120;
const locks = new Set<string>();
const error = (message: string, status = 400) =>
  NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
const allowed = {
  client: ["refresh", "create", "pay", "cancel", "reopen", "reclaim", "invite"],
  worker: ["refresh", "claim", "submit", "reclaim"],
  auditor: ["refresh"],
};
function brief(b: { name: unknown; details: unknown }) {
  if (
    typeof b.name !== "string" ||
    !b.name.trim() ||
    b.name.length > 72 ||
    typeof b.details !== "string" ||
    b.details.length > 480
  )
    throw Error("Invalid input");
  return JSON.stringify({ name: b.name.trim(), details: b.details.trim() });
}
export async function POST(r: NextRequest) {
  const origin = r.headers.get("origin");
  if (
    !r.headers.get("content-type")?.startsWith("application/json") ||
    Number(r.headers.get("content-length")) > 8192 ||
    r.headers.get("sec-fetch-site") === "cross-site" ||
    (origin &&
      origin !== "https://" + r.headers.get("host") &&
      origin !== "http://" + r.headers.get("host"))
  )
    return error("denied", 403);
  const previous = r.cookies.get("oc_session")?.value;
  const session =
    previous && /^[a-f0-9]{64}$/.test(previous)
      ? previous
      : randomBytes(32).toString("hex");
  let lock = "";
  try {
    const raw = await r.text();
    if (raw.length > 8192) return error("invalid");
    const b = JSON.parse(raw);
    const { workspace, role, participant } = access(session, b.token);
    const action = b.action;
    if (!allowed[role].includes(action)) return error("denied", 403);
    if (action !== "refresh" && previous !== session)
      return error("expired", 401);
    const owner = account(workspace),
      pub = owner.publicKey();
    const ws = new Workspace(owner, account(workspace, participant));
    const worker = ws.worker.publicKey();
    if (action === "invite") {
      if (!["worker", "auditor"].includes(b.role)) return error("invalid");
      return NextResponse.json(
        { token: invite(workspace, b.role) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (action !== "refresh") {
      if (locks.has(pub)) return error("conflict", 409);
      locks.add(pub);
      lock = pub;
      const rows = await ws.list();
      const pending = rows.find((j) => j.status === "Paying");
      if (pending && (action !== "pay" || pending.id !== b.id))
        return error("pending", 409);
      if (action === "create") {
        const args = batch(b);
        const encrypted = seal(workspace, "brief", brief(b));
        if (rows.length + args[0] > 40) return error("full");
        const first = numberIn(b.first, 1, 40);
        if (first !== rows.length + 1) return error("conflict", 409);
        if (!rows.length && !(await horizon("accounts/" + pub)))
          await fund(owner);
        await ws.create(...args, encrypted, first);
      } else {
        const id = numberIn(b.id, 1, 40),
          job = rows.find((j) => j.id === id);
        if (!job) return error("invalid");
        if (action === "pay") {
          if (!job.participant || !["Submitted", "Paying"].includes(job.status))
            return error("conflict", 409);
          const payer = new Workspace(
            owner,
            account(workspace, job.participant),
          );
          if (job.status === "Submitted") {
            await start(guardEscrow, [
              issueTicket({
                workspace,
                id,
                participant: job.participant,
                action: "pay",
              }),
              Date.now() + 135000,
            ]);
          }
          await payer.pay(job);
        } else if (action === "claim") {
          if (job.status !== "Open") return error("conflict", 409);
          if (job.tier > (await ws.score())) return error("locked", 403);
          await start(guardEscrow, [
            issueTicket({ workspace, id, participant, action: "claim" }),
            Date.now() + 30000,
          ]);
          await ws.claim(id, participant);
        } else if (action === "submit") {
          if (job.worker !== worker) return error("denied", 403);
          const url = link(b.url);
          await ws.submit(id, url, seal(workspace, "delivery:" + id, url));
        } else await ws.write(action, id);
      }
    }
    const [rows, score, acct] = await Promise.all([
      ws.list(),
      role === "worker" ? ws.score() : 0,
      role === "worker" ? horizon("accounts/" + worker) : null,
    ]);
    const events = rows.length ? await history(pub) : [];
    const jobs = rows.map((j) => {
      const {
        brief: encrypted,
        participant: subject,
        link: sealed,
        ...job
      } = j;
      const info = JSON.parse(open(workspace, "brief", encrypted));
      const mine = role === "worker" && subject === participant;
      const url =
        sealed && (role === "client" || mine)
          ? open(workspace, "delivery:" + j.id, sealed)
          : undefined;
      if (url && hex(digest(url)) !== job.delivery) throw Error("invalid");
      return {
        ...job,
        name: info.name,
        details: role === "auditor" ? "" : info.details,
        url,
        mine,
      };
    });
    const balance = Number(
      acct?.balances.find(
        (v: { asset_type: string }) => v.asset_type === "native",
      )?.balance ?? 0,
    );
    const resp = NextResponse.json(
      {
        role,
        owner: pub,
        worker: role === "worker" ? worker : null,
        jobs,
        events,
        balance,
        score,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
    if (previous !== session)
      resp.cookies.set("oc_session", session, {
        httpOnly: true,
        sameSite: "lax",
        secure: !!process.env.VERCEL,
        maxAge: 31536000,
        path: "/",
      });
    return resp;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (["invalidInvite", "ownInvite", "conflict", "config"].includes(msg))
      return error(msg, 403);
    if (
      msg === "Invalid input" ||
      msg.startsWith("Use ") ||
      e instanceof SyntaxError
    )
      return error("invalid");
    if (msg.startsWith("Friendbot")) return error("faucet", 503);
    return error("network", 502);
  } finally {
    if (lock) locks.delete(lock);
  }
}
