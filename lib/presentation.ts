import type { Job, Receipt } from "./ledger";
import type { Role } from "./access";
export type Task = Omit<Job, "participant" | "brief" | "link"> & {
  name: string;
  details: string;
  url?: string;
  mine: boolean;
};
export type Board = {
  role: Role;
  owner: string;
  worker: string | null;
  score: number;
  balance: number;
  jobs: Task[];
  events: Receipt[];
};
export const explorer = (hash: string, type = "tx") =>
  "https://stellar.expert/explorer/testnet/" + type + "/" + hash;
export const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-5);
export const tag = (n: number) => "OC-" + String(n).padStart(3, "0");
export function elapsed(j: Task, events: Receipt[]) {
  const paid = events.find((e) => e.id === j.id && e.action === "settle");
  const reserved = events.find((e) => e.id === j.id && e.action === "reserve");
  return paid && reserved ? (paid.at - reserved.at) / 1000 : null;
}
export const belongs = (id: number, e: Receipt) =>
  id >= e.id && id < e.id + e.units;
