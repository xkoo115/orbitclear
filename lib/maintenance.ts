import { account, seal, open } from "./access";
import { Workspace } from "./ledger";

type Ticket = {
  workspace: string;
  action: "claim" | "pay";
  id: number;
  participant: string;
  requested: number;
};
export function issueTicket(fields: Omit<Ticket, "requested">) {
  return seal(
    "escrow",
    "maintenance:v1",
    JSON.stringify({ ...fields, requested: Date.now() }),
  ).toString("base64url");
}
export async function maintain(ticket: string): Promise<number> {
  "use step";
  const { workspace, action, id, participant, requested }: Ticket = JSON.parse(
    open("escrow", "maintenance:v1", Buffer.from(ticket, "base64url")),
  );
  const ws = new Workspace(account(workspace), account(workspace, participant));
  const rows = await ws.list(),
    job = rows.find((j) => j.id === id);
  if (!job) return 0;
  if (
    action === "claim" &&
    job.status === "Open" &&
    Date.now() < requested + 120000
  )
    return Date.now() + 30000;
  if (job.participant !== participant || job.worker !== ws.worker.publicKey())
    return 0;
  if (action === "claim") {
    if (job.status !== "Claimed") return 0;
    const due = job.until * 1000 + 6000;
    if (due > Date.now()) return due;
    if (rows.some((j) => j.status === "Paying")) return Date.now() + 60000;
    await ws.write("reclaim", id);
  } else if (action === "pay" && job.status === "Paying" && job.payout) {
    await ws.pay(job);
  }
  return 0;
}
maintain.maxRetries = 5;
