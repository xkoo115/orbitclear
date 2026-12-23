import proof from "./proof.json";
import type { Job } from "./ledger";
export type Meta = {
  name: string;
  details?: string;
  url?: string;
  source: string;
  person?: number;
  kind: number;
};
export type Entry = { label: string; hash: string; id: number; ms?: number };
export type Board = {
  owner: string;
  worker: string;
  jobs: Job[];
  events: Entry[];
  meta: Record<number, Meta>;
  balance: number;
  score: number;
  index: number;
  people: number;
};
export const examples = [
  "Label satellite imagery",
  "Transcribe audio clips",
  "Validate model outputs",
  "Translate product copy",
  "Translate product copy",
  "Review mobile layouts",
];
export const brief = [
  "Label the land cover in the supplied image set. Deliver a link to your annotations.",
  "Return a time-coded transcript of the sample recordings.",
  "Flag incorrect responses and submit a review sheet.",
  "Translate the assigned copy and submit a public document link.",
  "Translate the assigned copy and submit a public document link.",
  "Review the mobile checkout and share annotated screenshots.",
];
export const sample = (i: number, source: string, person = 0): Meta => ({
  name: examples[i],
  details: brief[i],
  kind: i,
  source,
  person,
  url: i === 0 || i === 3 ? "https://stellar.org/learn" : undefined,
});
export const preview: Board = {
  owner: proof.owner,
  worker: proof.worker,
  jobs: proof.snapshot as Job[],
  balance: 25,
  score: 1,
  index: 0,
  people: 1,
  meta: Object.fromEntries(
    [
      proof.demo,
      proof.demo,
      proof.unlock,
      proof.submission,
      proof.batch,
      proof.extra,
    ].map((s, i) => [i + 1, sample(i, s)]),
  ),
  events: [
    { label: "Escrow funded", hash: proof.extra, id: 6 },
    { label: "Work submitted", hash: proof.submission, id: 4 },
    { label: "Task claimed", hash: proof.claim, id: 4 },
    { label: "Batch funded", hash: proof.batch, id: 4 },
    { label: "Funds reclaimed", hash: proof.reclaim, id: 2 },
    { label: "Tier 1 unlocked", hash: proof.unlock, id: 3 },
    {
      label: "Credit issued",
      hash: proof.settlement,
      id: 1,
      ms: proof.elapsed,
    },
    { label: "Sponsored payout", hash: proof.payout, id: 1 },
    { label: "Payout reserved", hash: proof.reservation!, id: 1 },
    { label: "Guided demo funded", hash: proof.demo, id: 1 },
  ],
};
export const shorten = (s: string) => s.slice(0, 6) + "…" + s.slice(-5);
export const amount = (stroops: number) =>
  (stroops / 1e7).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const explorer = (hash: string, type = "tx") =>
  "https://stellar.expert/explorer/testnet/" + type + "/" + hash;
export const clock = (s: number) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
export const tag = (id: number) => "OC-" + String(id).padStart(3, "0");
