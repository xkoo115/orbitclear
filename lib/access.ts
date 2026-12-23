import {
  createHmac,
  randomBytes,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import deployment from "./deployment.json";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export type Role = "client" | "worker" | "auditor";
function localKey() {
  if (process.env.VERCEL) throw Error("config");
  const folder = path.resolve(".orbit");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = path.join(folder, "session");
  if (!existsSync(file)) {
    try {
      writeFileSync(file, randomBytes(32).toString("hex"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
  return readFileSync(file, "utf8");
}
let cached: string | undefined;
function derive(s: string) {
  const seed = (cached ??= process.env.ORBIT_SESSION_KEY || localKey());
  if (seed.length < 32) throw Error("config");
  return createHmac("sha256", seed)
    .update(deployment.contract + ":" + s)
    .digest();
}
export const account = (workspace: string, participant?: string) =>
  Keypair.fromRawEd25519Seed(
    derive(
      participant
        ? "worker:" + workspace + ":" + participant
        : "owner:" + workspace,
    ),
  );
export function invite(workspace: string, role: "worker" | "auditor") {
  const data =
    workspace + "." + role + "." + (Math.floor(Date.now() / 1000) + 30 * 86400);
  return data + "." + derive("invite:" + data).toString("hex");
}
export function access(
  cookie: string,
  token: unknown,
): { workspace: string; role: Role; participant: string } {
  const home = derive("home:" + cookie).toString("hex");
  const participant = derive("user:" + cookie).toString("hex");
  if (token === undefined || token === "")
    return { workspace: home, role: "client", participant };
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}\.(worker|auditor)\.\d{10}\.[a-f0-9]{64}$/.test(token)
  )
    throw Error("invalidInvite");
  const [workspace, role, expires, mac] = token.split(".");
  if (
    Number(expires) * 1000 <= Date.now() ||
    !timingSafeEqual(
      derive("invite:" + token.slice(0, -65)),
      Buffer.from(mac, "hex"),
    )
  )
    throw Error("invalidInvite");
  if (workspace === home && role === "worker") throw Error("ownInvite");
  return { workspace, role: role as Role, participant };
}
export function seal(workspace: string, purpose: string, plain: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      derive("meta:" + workspace + ":" + purpose),
      iv,
    );
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
export function open(workspace: string, purpose: string, sealed: Uint8Array) {
  const decoder = createDecipheriv(
    "aes-256-gcm",
    derive("meta:" + workspace + ":" + purpose),
    sealed.slice(0, 12),
  );
  decoder.setAuthTag(sealed.slice(12, 28));
  return Buffer.concat([
    decoder.update(sealed.slice(28)),
    decoder.final(),
  ]).toString("utf8");
}
