import { sleep } from "workflow";
import { maintain } from "../lib/maintenance";

// Enqueue before the original write. The step reads the confirmed ledger, never
// assumes a claim or payment based on the request alone.
export async function guardEscrow(ticket: string, firstCheck: number) {
  "use workflow";
  await sleep(new Date(firstCheck));
  for (let i = 0; i < 12; i++) {
    const next = await maintain(ticket);
    if (!next) return;
    await sleep(new Date(next));
  }
  throw Error("Escrow requires manual reconciliation");
}
