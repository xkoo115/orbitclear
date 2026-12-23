import { Keypair, Address, Operation } from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fund, send, native } from "../lib/network";
async function deploy() {
  const wasm = readFileSync(
    "contracts/orbit_escrow/target/wasm32v1-none/release/orbit_escrow.wasm",
  );
  const k = Keypair.random();
  await fund(k);
  const upload = await send(k, Operation.uploadContractWasm({ wasm }));
  console.log("WASM", upload.hash);
  const wasmHash = createHash("sha256").update(wasm).digest();
  const deployment = await send(
    k,
    Operation.createCustomContract({
      address: new Address(k.publicKey()),
      wasmHash,
      constructorArgs: [native.toScVal()],
    }),
  );
  const info = {
    contract: String(deployment.result),
    upload: upload.hash,
    deployment: deployment.hash,
    wasm: wasmHash.toString("hex"),
  };
  console.log(info);
  writeFileSync("lib/deployment.json", JSON.stringify(info, null, 2) + "\n");
}
deploy().catch((e) => {
  console.error(e.message.slice(0, 600), e.cause?.code);
  process.exitCode = 1;
});
