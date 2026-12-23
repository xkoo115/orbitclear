import { useEffect, useRef, useState, ReactNode } from "react";
import {
  ArrowUpRight,
  AudioLines,
  Box,
  Braces,
  Check,
  CheckCheck,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  FileText,
  Image as ImageIcon,
  Languages,
  Layers,
  LockKeyhole,
  MonitorSmartphone,
  RotateCcw,
  TimerReset,
  X,
  Zap,
} from "lucide-react";
import type { Job } from "../lib/ledger";
import {
  Board,
  Entry,
  amount,
  clock,
  explorer,
  shorten,
  tag,
} from "../lib/presentation";

export const labels = {
  Submitted: "In review",
  Claimed: "In progress",
  Open: "Open",
  Paid: "Settled",
  Reclaimed: "Reclaimed",
  Paying: "Paying",
};
export function Badge({ job }: { job: Job }) {
  return (
    <span className={"badge " + job.status}>
      <i />
      {labels[job.status]}
    </span>
  );
}
export function Glyph({ kind }: { kind: number }) {
  const Icon =
    [
      ImageIcon,
      AudioLines,
      Braces,
      Languages,
      Languages,
      MonitorSmartphone,
      FileText,
    ][kind] || Box;
  return (
    <span className={"glyph g" + kind}>
      <Icon size={19} />
    </span>
  );
}
export function Receipt({ hash }: { hash: string }) {
  return (
    <a
      className="receipt"
      href={explorer(hash)}
      target="_blank"
      rel="noreferrer"
      title={hash}
    >
      {shorten(hash)} <ArrowUpRight size={14} />
    </a>
  );
}
export function Countdown({
  job,
  now,
  snapshot = false,
}: {
  job: Job;
  now: number;
  snapshot?: boolean;
}) {
  const seconds = Math.max(0, job.until - now);
  if (snapshot || job.status !== "Claimed")
    return (
      <span className="muted">
        {job.status === "Claimed" || job.status === "Open"
          ? job.ttl < 3600
            ? job.ttl / 60 + " min"
            : job.ttl / 3600 + " hours"
          : "—"}
      </span>
    );
  return (
    <div className={"timer " + (seconds <= 60 ? "urgent" : "")}>
      <span>
        <Clock3 size={13} />
        {seconds ? clock(seconds) : "Expired"}
      </span>
      <div>
        <i style={{ width: (100 * seconds) / job.ttl + "%" }} />
      </div>
    </div>
  );
}
export function Metrics({ data }: { data: Board }) {
  const active = data.jobs.filter(
    (j) => !["Paid", "Reclaimed"].includes(j.status),
  );
  const reclaimed = data.jobs.filter((j) => j.status === "Reclaimed");
  const times = data.events.flatMap((e) => (e.ms ? [e.ms] : []));
  const average = times.length
    ? (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1)
    : "—";
  const total = (list: Job[]) => amount(list.reduce((s, j) => s + j.amount, 0));
  const cards = [
    {
      title: "Locked in escrow",
      icon: LockKeyhole,
      value: total(active),
      unit: "XLM",
      note: "Secured by Soroban",
    },
    {
      title: "Active tasks",
      icon: Layers,
      value: active.length,
      note:
        active.filter((j) => j.status === "Submitted").length +
        " awaiting review",
    },
    {
      title: "Funds reclaimed",
      icon: TimerReset,
      value: total(reclaimed),
      unit: "XLM",
      note: reclaimed.length + " timed out",
    },
    {
      title: "Avg. settlement",
      icon: Zap,
      value: average,
      unit: times.length ? "sec" : "",
      note: "Approval to credit",
    },
  ];
  return (
    <section className="metrics">
      {cards.map(({ title, icon: Icon, value, unit, note }, i) => (
        <article key={title} className={"metric m" + i}>
          {i === 0 && (
            <svg
              className="rings"
              viewBox="0 0 200 150"
              fill="none"
              aria-hidden="true"
            >
              {Array.from({ length: 18 }, (_, n) => (
                <ellipse
                  key={n}
                  cx="160"
                  cy="90"
                  rx={36 + n * 4.6}
                  ry={92 + n * 3}
                  stroke="currentColor"
                  strokeWidth=".75"
                  transform={"rotate(" + (24 + n * 1.9) + " 160 90)"}
                />
              ))}
            </svg>
          )}
          <div>
            <Icon size={17} />
            {title}
          </div>
          <strong>
            {value} <small>{unit}</small>
          </strong>
          <p>{note}</p>
        </article>
      ))}
    </section>
  );
}
export function Activity({
  events,
  open,
}: {
  events: Entry[];
  open?: () => void;
}) {
  return (
    <div className="activity">
      {events.map((e) => {
        const Icon = e.label.includes("reclaim")
          ? RotateCcw
          : e.label.includes("funded")
            ? LockKeyhole
            : e.label.includes("payout")
              ? CircleDollarSign
              : e.label.includes("submitted")
                ? CheckCheck
                : e.label.includes("claimed")
                  ? Layers
                  : Check;
        return (
          <div key={e.hash} className="event">
            <span
              className={
                "eventIcon " +
                (Icon === RotateCcw
                  ? "amber"
                  : Icon === Check || Icon === CircleDollarSign
                    ? "mint"
                    : "")
              }
            >
              <Icon size={15} />
            </span>
            <div>
              <b>{e.label}</b>
              <small>
                {tag(e.id)} <em>·</em> <Receipt hash={e.hash} />
              </small>
            </div>
          </div>
        );
      })}
      {!events.length && <p>No transactions yet.</p>}
      {open && (
        <button className="textbtn" onClick={open}>
          View all transactions <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={drawer ? "drawer" : ""}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div>
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close} className="square">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export type Draft = {
  name: string;
  details: string;
  units: number;
  cents: number;
  tier: number;
  ttl: number;
};
export function Batch({ save }: { save: (d: Draft) => void }) {
  const [units, setUnits] = useState(3),
    [price, setPrice] = useState("25");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save({
          name: String(f.get("title")).trim(),
          details: String(f.get("details")),
          units,
          cents: Math.round(Number(price) * 100),
          ttl: Number(f.get("ttl")),
          tier: Number(f.get("tier")),
        });
      }}
    >
      <label>
        Task title
        <input
          required
          name="title"
          pattern=".*\S.*"
          placeholder="e.g. Annotate product images"
          maxLength={64}
        />
      </label>
      <label>
        Delivery instructions
        <textarea
          name="details"
          maxLength={700}
          placeholder="What should each worker deliver?"
          rows={3}
        />
      </label>
      <div className="pair">
        <label>
          Microtasks
          <input
            required
            type="number"
            min="1"
            max="8"
            value={units || ""}
            onChange={(e) => setUnits(+e.target.value)}
          />
        </label>
        <label>
          XLM per task
          <input
            required
            type="number"
            step=".01"
            min=".01"
            max="100"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
      </div>
      <div className="pair">
        <label>
          Time after claim
          <select name="ttl" defaultValue="3600">
            <option value="60">60 sec · Demo</option>
            <option value="3600">1 hour</option>
            <option value="14400">4 hours</option>
            <option value="86400">24 hours</option>
            <option value="604800">7 days</option>
          </select>
        </label>
        <label>
          Worker eligibility
          <select name="tier">
            <option value="0">Tier 0 · Everyone</option>
            <option value="1">Tier 1 · Proven</option>
          </select>
        </label>
      </div>
      <p>
        Testnet only. Titles and delivery links stay in this browser. Use public
        sample data.
      </p>
      <button className="primary">
        <LockKeyhole size={16} />
        Lock {(Number(price) * units).toFixed(2)} XLM &amp; create
      </button>
    </form>
  );
}
