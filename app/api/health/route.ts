import { chain, networkPassphrase } from "../../../lib/network";
import { createHash } from "node:crypto";
import deployment from "../../../lib/deployment.json";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  try {
    const [network, ledger, wasm] = await Promise.all([
      chain.getNetwork(),
      chain.getLatestLedger(),
      chain.getContractWasmByContractId(deployment.contract),
    ]);
    if (
      network.passphrase !== networkPassphrase ||
      createHash("sha256").update(wasm).digest("hex") !== deployment.wasm ||
      (process.env.VERCEL &&
        (!process.env.ORBIT_SESSION_KEY ||
          process.env.ORBIT_SESSION_KEY.length < 32))
    )
      throw Error();
    return Response.json(
      {
        ok: true,
        network: "testnet",
        contract: deployment.contract,
        ledger: ledger.sequence,
      },
      { headers },
    );
  } catch {
    return Response.json({ ok: false }, { headers, status: 503 });
  }
}
