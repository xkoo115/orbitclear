import {
  useEffect,
  useRef,
  useState,
  ReactNode,
  ButtonHTMLAttributes,
} from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  Check,
  CheckCheck,
  Clock3,
  Coins,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  Layers,
  LockKeyhole,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  TimerReset,
  UserRoundCheck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import type { Receipt } from "../lib/ledger";
import {
  Board,
  Task,
  elapsed,
  explorer,
  short,
  tag,
} from "../lib/presentation";
import { Translate, Locale, duration, countdown, Word } from "../lib/i18n";

export function IconButton({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      title={label}
      aria-label={label}
      {...props}
      className={"icon " + (props.className || "")}
    >
      {children}
    </button>
  );
}
export function CopyButton({ value, t }: { value: string; t: Translate }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      label={t(copied ? "copied" : "copy")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          window.prompt(t("copy"), value);
        }
      }}
    >
      {copied ? <Check /> : <Copy />}
    </IconButton>
  );
}
export function Badge({ job, t }: { job: Task; t: Translate }) {
  return (
    <span className={"badge " + job.status}>
      <i />
      {t(job.status)}
    </span>
  );
}
export function TimeLeft({
  job,
  now,
  locale,
}: {
  job: Task;
  now: number;
  locale: Locale;
}) {
  if (job.status === "Open")
    return <span className="muted">{duration(job.ttl, locale)}</span>;
  if (job.status !== "Claimed") return <span className="muted">—</span>;
  const secs = Math.max(0, job.until - now);
  return (
    <div className={"timer " + (secs <= 60 ? "urgent" : "")}>
      <span dir="ltr">
        <Clock3 size={13} />
        {countdown(secs, locale)}
      </span>
      <div>
        <i style={{ width: (100 * secs) / job.ttl + "%" }} />
      </div>
    </div>
  );
}
export function Orbital() {
  return (
    <svg
      className="orbital"
      viewBox="0 0 500 245"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="swoop" x1="0" x2="1" y1="1" y2="0">
          <stop stopColor="#168b86" stopOpacity=".1" />
          <stop offset=".35" stopColor="#55e4c0" />
          <stop offset=".63" stopColor="#b2ffde" />
          <stop offset="1" stopColor="#2abfbe" stopOpacity=".2" />
        </linearGradient>
        <radialGradient id="pearl" cx=".33" cy=".2" r=".85">
          <stop stopColor="#ddffe8" />
          <stop offset=".28" stopColor="#76f6c8" />
          <stop offset=".67" stopColor="#14ae9c" />
          <stop offset="1" stopColor="#096c71" />
        </radialGradient>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle r=".75" cx="2" cy="2" fill="#b2fffa" opacity=".35" />
        </pattern>
      </defs>
      <rect width="500" height="245" fill="url(#dots)" />
      <g transform="translate(316 120) rotate(-28)">
        {Array.from({ length: 17 }, (_, i) => (
          <ellipse
            key={i}
            rx={118 + i * 4}
            ry={106 + i * 4}
            stroke="#72dec8"
            strokeWidth=".7"
            opacity={0.35 - i * 0.018}
          />
        ))}
        {Array.from({ length: 28 }, (_, i) => (
          <ellipse
            key={i}
            rx={262 - i * 2}
            ry={52 + i * 1.4}
            transform={"rotate(" + (-6 + i * 0.42) + ")"}
            stroke="url(#swoop)"
            strokeWidth={i === 27 ? 2 : 0.8}
            opacity={0.18 + i * 0.02}
          />
        ))}
        <circle r="49" cy="-7" fill="url(#pearl)" />
        <circle cx="-174" cy="42" r="10" fill="url(#pearl)" />
        <circle cx="106" cy="-69" r="5" fill="#b3fdd9" />
      </g>
    </svg>
  );
}
export function Metrics({
  data,
  t,
  locale,
  money,
  hidden,
  hide,
}: {
  data: Board;
  t: Translate;
  locale: Locale;
  money: (n: number) => string;
  hidden: boolean;
  hide: () => void;
}) {
  const active = data.jobs.filter(
    (j) => j.status !== "Paid" && j.status !== "Reclaimed",
  );
  const returned = data.events
    .filter((e) => e.action === "cancel" || e.action === "reclaim")
    .reduce(
      (sum, e) => sum + (data.jobs.find((j) => j.id === e.id)?.amount || 0),
      0,
    );
  const times = data.jobs
    .map((j) => elapsed(j, data.events))
    .filter((n): n is number => n !== null);
  const seconds = times.length
    ? duration(times.reduce((a, b) => a + b, 0) / times.length, locale)
    : "—";
  const worker = data.role === "worker";
  const stats = worker
    ? [
        { icon: ShieldCheck, label: t("tier"), value: data.score ? 1 : 0 },
        { icon: CheckCheck, label: t("credits"), value: data.score },
        {
          icon: Layers,
          label: t("active"),
          value: active.filter((j) => j.mine).length,
        },
      ]
    : [
        { icon: Layers, label: t("active"), value: active.length },
        {
          icon: TimerReset,
          label: t("returned"),
          value: money(returned),
          unit: "XLM",
        },
        { icon: Zap, label: t("average"), value: seconds },
      ];
  return (
    <section className="hero">
      <Orbital />
      <div className="heroMain">
        <div className="heroLabel">
          {worker ? <Wallet /> : <LockKeyhole />}
          {t(worker ? "balance" : "escrow")}{" "}
          <IconButton label={t(hidden ? "show" : "hide")} onClick={hide}>
            {hidden ? <EyeOff /> : <Eye />}
          </IconButton>
        </div>
        <strong dir="ltr">
          {money(
            worker
              ? Math.round(data.balance * 1e7)
              : active.reduce((s, j) => s + j.amount, 0),
          )}{" "}
          <small>XLM</small>
        </strong>
        <div className="heroSub">
          <ShieldCheck />
          {worker ? t("sponsored") : t("testnet")}
        </div>
      </div>
      <div className="heroStats">
        {stats.map(({ icon: Icon, label, value, unit }) => (
          <div key={label}>
            <span>
              <Icon />
              {label}
            </span>
            <b dir="auto">
              {typeof value === "number" ? value.toLocaleString(locale) : value}{" "}
              {unit && <small>{unit}</small>}
            </b>
          </div>
        ))}
      </div>
    </section>
  );
}
const eventTypes: Record<string, Word> = {
  create: "funded",
  claim: "Claimed",
  submit: "Submitted",
  pay: "paid",
  settle: "settle",
  reserve: "reserve",
  reopen: "Open",
  cancel: "Reclaimed",
  reclaim: "Reclaimed",
};
const eventIcons: Record<string, typeof Check> = {
  create: LockKeyhole,
  claim: UserRoundCheck,
  submit: FileCheck2,
  pay: Coins,
  settle: CheckCheck,
  reserve: Clock3,
  reopen: RotateCcw,
  cancel: ArrowDownLeft,
  reclaim: ArrowDownLeft,
};
export function Events({
  items,
  t,
  locale,
}: {
  items: Receipt[];
  t: Translate;
  locale: Locale;
}) {
  if (!items.length)
    return (
      <div className="empty compact">
        <ReceiptText size={26} />
        {t("noHistory")}
      </div>
    );
  return (
    <div className="events">
      {items.map((e) => {
        const Icon = eventIcons[e.action] || Box;
        return (
          <a
            className="event"
            key={e.hash}
            href={explorer(e.hash)}
            target="_blank"
            rel="noreferrer"
            title={e.hash}
          >
            <span className="symbol">
              <Icon />
            </span>
            <div>
              <b>{t(eventTypes[e.action])}</b>
              <small>
                <bdi>
                  {tag(e.id)}
                  {e.units > 1 ? " – " + tag(e.id + e.units - 1) : ""}
                </bdi>{" "}
                ·{" "}
                {new Date(e.at).toLocaleString(locale, {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </small>
            </div>
            <code dir="ltr">{short(e.hash)}</code>
            <ArrowUpRight />
          </a>
        );
      })}
    </div>
  );
}
export function Modal({
  title,
  close,
  t,
  children,
}: {
  title: string;
  t: Translate;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div>
        <div className="between">
          <h2>{title}</h2>
          <IconButton label={t("close")} onClick={close}>
            <X />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Batch({
  save,
  t,
  locale,
  limit,
}: {
  save: (draft: Record<string, unknown>) => void;
  t: Translate;
  locale: Locale;
  limit: number;
}) {
  const [units, setUnits] = useState(1),
    [price, setPrice] = useState(""),
    [name, setName] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save({
          name: name.trim(),
          details: String(f.get("details")),
          units,
          cents: Math.round(Number(price) * 100),
          ttl: Number(f.get("ttl")),
          tier: Number(f.get("tier")),
        });
      }}
    >
      <label>
        {t("name")}
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={72}
        />
      </label>
      <label>
        {t("details")}
        <textarea name="details" maxLength={480} rows={3} />
      </label>
      <div className="pair">
        <label>
          {t("units")}
          <input
            required
            type="number"
            min="1"
            max={Math.min(8, limit)}
            value={units || ""}
            onChange={(e) => setUnits(+e.target.value)}
          />
        </label>
        <label>
          {t("price")}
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
          {t("deadline")}
          <select name="ttl" defaultValue="86400">
            {[60, 900, 3600, 14400, 86400, 604800].map((n) => (
              <option value={n} key={n}>
                {duration(n, locale)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("tier")}
          <select name="tier">
            {[0, 1].map((n) => (
              <option value={n} key={n}>
                {t("tier")} {n.toLocaleString(locale)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="summary between">
        {t("total")}
        <b dir="ltr">
          {(Number(price) * units).toLocaleString(locale, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}{" "}
          XLM
        </b>
      </div>
      <p>
        {t("testnet")} · {t("auto")}
      </p>
      <button className="primary" disabled={!name.trim() || !price}>
        <LockKeyhole />
        {t("create")}
      </button>
    </form>
  );
}
