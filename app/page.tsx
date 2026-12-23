"use client";
import { useEffect, useState, useRef } from "react";
import {
  Activity as Pulse,
  ArrowUpRight,
  BriefcaseBusiness,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import type { Job } from "../lib/ledger";
import {
  Board,
  Meta,
  amount,
  explorer,
  preview,
  sample,
  shorten,
  tag,
} from "../lib/presentation";
import {
  Badge,
  Batch,
  Countdown,
  Activity,
  Metrics,
  Glyph,
  Modal,
  labels,
  type Draft,
} from "./components";
import deployment from "../lib/deployment.json";
import proof from "../lib/proof.json";
const roles = ["Client", "Worker", "Auditor"] as const;
const icons = [BriefcaseBusiness, UserRound, ShieldCheck];
const order = ["Paying", "Submitted", "Claimed", "Open", "Paid", "Reclaimed"];
const copy: Record<string, string> = {
  demo: "Funding 3 tasks on Testnet",
  create: "Locking XLM in escrow",
  claim: "Claiming task",
  submit: "Recording delivery",
  pay: "Reserving, paying and issuing credit",
  reclaim: "Returning escrow to client",
  reopen: "Funding task again",
  refresh: "Syncing with Stellar",
};
const storage = "orbitclear-" + deployment.contract;
const seconds = () => Math.floor(Date.now() / 1000);
export default function Home() {
  const [data, setData] = useState<Board>(preview),
    [role, setRole] = useState<(typeof roles)[number]>("Client");
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [modal, setModal] = useState(""),
    [now, setNow] = useState(0);
  const [reveal, setReveal] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [notice, setNotice] = useState("");
  const gate = useRef(false),
    last = useRef(0);
  const client = role === "Client",
    worker = role === "Worker",
    audit = role === "Auditor",
    snapshot = data.owner === preview.owner;
  const close = () => setModal("");
  const meta = (job: Job): Meta =>
    data.meta[job.id] || {
      name: "Microtask " + tag(job.id),
      kind: 6,
      source: "",
    };
  const chosen = data.jobs.find((j) => String(j.id) === modal);
  const visible = data.jobs
    .filter(
      (j) =>
        (filter === "All" || filter === j.status) &&
        (meta(j).name + " " + tag(j.id))
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        order.indexOf(a.status) - order.indexOf(b.status) || b.id - a.id,
    );
  async function run(
    action: string,
    id = 0,
    draft?: Draft,
    url?: string,
    idx = data.index,
    prior = data,
  ) {
    if (gate.current) return;
    gate.current = true;
    setBusy(action);
    setError("");
    setNotice("");
    close();
    try {
      const response = await fetch("/api/orbit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          id,
          index: idx,
          url,
          units: draft?.units,
          cents: draft?.cents,
          tier: draft?.tier,
          ttl: draft?.ttl,
        }),
      });
      const r = await response.json();
      if (!response.ok) throw Error(r.error);
      const same = r.owner === prior.owner;
      const info: Record<number, Meta> = same ? { ...prior.meta } : {};
      const first = r.first;
      if (action === "demo")
        for (let i = 0; i < 3; i++)
          info[first + i] = sample(i, r.events[0].hash, idx);
      if (draft)
        for (let i = 0; i < draft.units; i++)
          info[first + i] = {
            name:
              draft.name +
              (draft.units > 1 ? " · " + (i + 1) + "/" + draft.units : ""),
            details: draft.details,
            source: r.events[0].hash,
            kind: 6,
          };
      if (id && info[id])
        info[id] = {
          ...info[id],
          source: r.events.at(-1).hash,
          ...(url ? { url } : {}),
          ...(action === "claim" ? { person: idx } : {}),
        };
      const next: Board = {
        ...r,
        meta: info,
        events: [...r.events.reverse(), ...(same ? prior.events : [])],
        people: Math.max(idx + 1, same ? prior.people : 1),
      };
      setData(next);
      localStorage.setItem(storage, JSON.stringify(next));
      if (action !== "refresh") {
        setFilter("All");
        setQuery("");
        setNotice(
          action === "demo"
            ? "Review the first delivery, then check Tier 1 in Worker. The 60-second task reclaims automatically."
            : action === "pay"
              ? "Payment confirmed. Worker credit increased by one."
              : r.events[0].label + " on Stellar Testnet.",
        );
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection interrupted. Refresh to check the ledger.",
      );
    } finally {
      gate.current = false;
      setBusy("");
    }
  }
  useEffect(() => {
    setNow(seconds());
    try {
      const saved = localStorage.getItem(storage);
      if (saved) {
        const board: Board = JSON.parse(saved);
        setData(board);
        void run("refresh", 0, undefined, undefined, board.index, board);
      }
    } catch {
      setError("Unable to restore browser data.");
    }
    const interval = setInterval(() => setNow(seconds()), 1000);
    return () => clearInterval(interval);
    // Restore this browser's metadata once. Ledger state always comes from the API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (
      snapshot ||
      busy ||
      !now ||
      now < last.current + 12 ||
      data.jobs.some((j) => j.status === "Paying")
    )
      return;
    const expired = data.jobs.find(
      (j) => j.status === "Claimed" && j.until + 2 <= now,
    );
    if (expired) {
      last.current = now;
      void run("reclaim", expired.id);
    }
  });
  function switchRole(r: (typeof roles)[number]) {
    setRole(r);
    setFilter("All");
    setQuery("");
    setReveal(false);
    close();
  }
  const start = (
    <button className="primary" onClick={() => run("demo")}>
      <Zap size={16} />
      Load guided demo
    </button>
  );
  const price = (job: Job) => (audit && !reveal ? "••••" : amount(job.amount));
  const receipt = (j: Job) => j.payout || meta(j).source;
  function controls(j: Job) {
    if (snapshot)
      return (
        <div className="stack">
          <p>
            This receipt belongs to the recorded demo. Start your own Testnet
            workspace to take action.
          </p>
          {start}
        </div>
      );
    if (j.status === "Claimed" && now >= j.until)
      return (
        <button className="primary" onClick={() => run("reclaim", j.id)}>
          Trigger auto-reclaim
        </button>
      );
    if (client) {
      if (["Submitted", "Paying"].includes(j.status))
        return (
          <button
            className="primary"
            onClick={() =>
              run("pay", j.id, undefined, undefined, meta(j).person ?? 0)
            }
          >
            <Zap size={16} />
            {j.status === "Paying"
              ? "Resume payout"
              : "Approve & sponsored payout"}
          </button>
        );
      if (j.status === "Reclaimed")
        return (
          <button className="primary" onClick={() => run("reopen", j.id)}>
            Reopen &amp; lock {amount(j.amount)} XLM
          </button>
        );
      if (j.status === "Open" || j.status === "Claimed")
        return (
          <button className="secondary" onClick={() => switchRole("Worker")}>
            Go to Worker <ChevronRight size={16} />
          </button>
        );
    }
    if (worker) {
      if (j.status === "Open")
        return (
          <button
            className="primary"
            disabled={data.score < j.tier}
            onClick={() => run("claim", j.id)}
          >
            {data.score < j.tier
              ? "Complete one task to unlock"
              : "Claim task · No deposit"}
          </button>
        );
      if (j.status === "Claimed" && j.worker === data.worker)
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                "submit",
                j.id,
                undefined,
                String(new FormData(e.currentTarget).get("url")),
              );
            }}
          >
            <label>
              Public delivery link
              <input
                required
                type="url"
                pattern="https://.+"
                name="url"
                placeholder="https://…"
                maxLength={800}
              />
            </label>
            <p>Only the URL digest is recorded on-chain.</p>
            <button className="primary">Submit delivery</button>
          </form>
        );
      if (j.status === "Submitted")
        return (
          <button className="secondary" onClick={() => switchRole("Client")}>
            Review as client <ChevronRight size={16} />
          </button>
        );
    }
  }
  const indicators = (
    <span className="network">
      <i />
      Stellar Testnet
    </span>
  );
  return (
    <>
      <header>
        <div className="wrap nav">
          <div className="brand">
            <img src="/logo.svg" width="36" height="36" alt="" />
            OrbitClear
          </div>
          <nav aria-label="Select role">
            {roles.map((r, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={r}
                  aria-pressed={role === r}
                  onClick={() => switchRole(r)}
                >
                  <Icon size={16} />
                  {r}
                </button>
              );
            })}
          </nav>
          <div className="navright">
            {indicators}
            <button onClick={() => setModal("help")} aria-label="How it works">
              <CircleHelp size={20} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading between">
          <div>
            <h1>
              {client
                ? "Client dashboard"
                : worker
                  ? "Worker portal"
                  : "Audit overview"}
            </h1>
            <p>
              {snapshot
                ? "Recorded Testnet workspace · Ledger " +
                  proof.ledger.toLocaleString("en-US")
                : client
                  ? "Manage task batches, escrow and sponsored payouts."
                  : worker
                    ? "Claim a task and get paid without a funded wallet."
                    : "Inspect escrow movements and verify receipts on Stellar."}
            </p>
          </div>
          <div className="actions">
            {!snapshot && (
              <button
                className="square secondary"
                aria-label="Refresh ledger"
                onClick={() => run("refresh")}
              >
                <RefreshCw size={16} />
              </button>
            )}
            {audit ? (
              <button className="secondary" onClick={() => setReveal(!reveal)}>
                {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                {reveal ? "Mask amounts" : "Reveal with auditor key"}
              </button>
            ) : (
              <button
                className={client ? "secondary" : "primary"}
                onClick={() => run("demo")}
              >
                <Zap size={16} className={client ? "violet" : ""} />
                Load guided demo
              </button>
            )}
            {client && (
              <button className="primary" onClick={() => setModal("batch")}>
                <Plus size={18} />
                New batch
              </button>
            )}
          </div>
        </div>
        {(error || notice) && (
          <div
            role="status"
            className={"notice between " + (error ? "error" : "")}
          >
            <span>{error || notice}</span>
            <button
              aria-label="Dismiss"
              onClick={() => {
                setError("");
                setNotice("");
              }}
            >
              <X size={16} />
            </button>
          </div>
        )}
        {client && <Metrics data={data} />}
        {worker && (
          <div className="wallet panel">
            <div>
              <p>
                <Wallet size={16} />
                Wallet balance
              </p>
              <h2>{data.balance.toFixed(2)} XLM</h2>
              <span>Gas sponsored by client</span>
            </div>
            <div>
              <p>
                <ShieldCheck size={16} />
                Reputation · {data.score} credits
              </p>
              <h2>Tier {data.score ? 1 : 0}</h2>
              <span>
                {data.score
                  ? "Premium tasks unlocked"
                  : "One payout unlocks Tier 1"}
              </span>
            </div>
            <div>
              <p>
                <UserRound size={16} />
                Temporary identity
              </p>
              <a
                href={explorer(data.worker, "account")}
                target="_blank"
                rel="noreferrer"
              >
                {shorten(data.worker)} ↗
              </a>
              {snapshot ? (
                <span>Recorded worker</span>
              ) : (
                <select
                  aria-label="Worker identity"
                  value={data.index}
                  onChange={(e) =>
                    run("refresh", 0, undefined, undefined, +e.target.value)
                  }
                >
                  {Array.from({ length: data.people }, (_, i) => (
                    <option value={i} key={i}>
                      Worker {i + 1}
                    </option>
                  ))}
                  {data.people < 100 && (
                    <option value={data.people}>+ New identity</option>
                  )}
                </select>
              )}
            </div>
          </div>
        )}
        {audit && (
          <div className="notice">
            <ShieldCheck size={17} /> Demo compliance check · Auditor key and
            amount masking are simulated. Stellar records are public.
          </div>
        )}
        <div className={worker ? "" : "columns"}>
          <section className="panel board">
            <div className="between toolbar">
              <h2>
                {client
                  ? "Task overview"
                  : worker
                    ? "Task board"
                    : "Escrow ledger"}{" "}
                <small>{data.jobs.length}</small>
              </h2>
              <div className="actions">
                <label className="search">
                  <Search size={15} />
                  <input
                    aria-label="Search tasks"
                    placeholder="Search tasks"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label className="filter">
                  <Filter size={14} />
                  <select
                    aria-label="Filter by status"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="All">All statuses</option>
                    {order.map((s) => (
                      <option key={s} value={s}>
                        {labels[s as Job["status"]]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            {worker ? (
              <div className="cards">
                {visible.map((j) => (
                  <button
                    key={j.id}
                    className="taskcard"
                    onClick={() => setModal(String(j.id))}
                  >
                    <div className="between">
                      <Glyph kind={meta(j).kind} />
                      <Badge job={j} />
                    </div>
                    <h3>{meta(j).name}</h3>
                    <p>{meta(j).details}</p>
                    <div className="between">
                      <strong>{amount(j.amount)} XLM</strong>
                      <span>
                        {j.tier > data.score && <LockKeyhole size={14} />} Tier{" "}
                        {j.tier}
                      </span>
                    </div>
                    <div className="between">
                      <Countdown job={j} now={now} snapshot={snapshot} />
                      <span>
                        {j.tier > data.score
                          ? "Locked"
                          : j.status === "Open"
                            ? "Claim task"
                            : j.worker === data.worker && j.status === "Claimed"
                              ? "Submit work"
                              : "View task"}{" "}
                        <ChevronRight size={15} />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Status</th>
                      <th>Reward</th>
                      <th>
                        {audit
                          ? "Funds flow"
                          : snapshot
                            ? "Time limit"
                            : "Time left"}
                      </th>
                      <th aria-label="Details" />
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((j) => (
                      <tr key={j.id} onClick={() => setModal(String(j.id))}>
                        <td>
                          <button className="task">
                            <Glyph kind={meta(j).kind} />
                            <span>
                              <b>{meta(j).name}</b>
                              <small>
                                {tag(j.id)} <em>·</em> Tier {j.tier}
                              </small>
                            </span>
                          </button>
                        </td>
                        <td>
                          <Badge job={j} />
                        </td>
                        <td className="money">
                          {price(j)} <small>XLM</small>
                        </td>
                        <td>
                          {audit ? (
                            <span className="muted">
                              {j.status === "Paid"
                                ? "To worker"
                                : j.status === "Reclaimed"
                                  ? "To client"
                                  : "In escrow"}
                            </span>
                          ) : (
                            <Countdown job={j} now={now} snapshot={snapshot} />
                          )}
                        </td>
                        <td>
                          {audit && receipt(j) ? (
                            <a
                              href={explorer(receipt(j))}
                              aria-label="Transaction"
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ArrowUpRight size={16} />
                            </a>
                          ) : (
                            <ChevronRight size={16} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!visible.length && (
              <div className="empty">
                No matching tasks.{" "}
                <button
                  onClick={() => {
                    setQuery("");
                    setFilter("All");
                  }}
                >
                  Clear filters
                </button>
              </div>
            )}
          </section>
          {!worker && (
            <aside className="panel">
              <div className="between">
                <h2>Recent activity</h2>
                <Pulse size={18} className="violet" />
              </div>
              <Activity
                events={data.events.slice(0, 5)}
                open={() => setModal("events")}
              />
            </aside>
          )}
        </div>
        <div className="below between">
          <span>
            <ShieldCheck size={15} /> Testnet only · No real funds
          </span>
          <a
            href={explorer(deployment.contract, "contract")}
            target="_blank"
            rel="noreferrer"
          >
            OrbitEscrow <code>{shorten(deployment.contract)}</code>
            <ArrowUpRight size={14} />
          </a>
        </div>
      </main>
      <footer>
        <button className="wrap between" onClick={() => setModal("events")}>
          <span>
            <Pulse size={16} />
            Transaction log <small>{data.events.length}</small>
          </span>
          <span>
            <span className="latest">
              {data.events[0]?.label} · {shorten(data.events[0]?.hash || "")}
            </span>
            <ChevronUp size={16} />
          </span>
        </button>
      </footer>
      {modal === "batch" && (
        <Modal title="Create task batch" close={close}>
          <Batch save={(draft) => run("create", 0, draft)} />
        </Modal>
      )}
      {modal === "events" && (
        <Modal title="Transaction log" close={close} drawer>
          <p>Stellar Testnet · Open any receipt in Stellar Expert.</p>
          <Activity events={data.events} />
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="How OrbitClear works" close={close}>
          <div className="stack">
            <p>
              Start with a recorded workspace or load a fresh demo. Each demo
              locks 118 Testnet XLM in three tasks.
            </p>
            <h3>1 · Client</h3>
            <p>
              Open the task in review and approve the delivery. Your sponsor
              covers account reserves and network fees.
            </p>
            <h3>2 · Worker</h3>
            <p>
              Check the 25 XLM payout and claim a Tier 1 task. Leave the
              60-second task untouched. Keep this page open for automatic
              reclaim.
            </p>
            <h3>3 · Auditor</h3>
            <p>
              Reveal amounts and open the transaction log to verify the refund
              and payment. Roles and compliance checks are simulated. Test
              identities are temporary and custodial.
            </p>
            {start}
          </div>
        </Modal>
      )}
      {chosen && (
        <Modal title={tag(chosen.id) + " · Task details"} close={close}>
          <div className="stack">
            <div className="between">
              <Glyph kind={meta(chosen).kind} />
              <Badge job={chosen} />
            </div>
            <h2>{meta(chosen).name}</h2>
            <p>{meta(chosen).details}</p>
            <div className="summary">
              <div className="between">
                Reward <b>{price(chosen)} XLM</b>
              </div>
              <div className="between">
                Eligibility <b>Tier {chosen.tier}</b>
              </div>
              <div className="between">
                Delivery window <b>{chosen.ttl / 60} min</b>
              </div>
              {chosen.status === "Claimed" && (
                <Countdown job={chosen} now={now} snapshot={snapshot} />
              )}
              <div className="between">
                Client <code>{shorten(data.owner)}</code>
              </div>
              {chosen.worker && (
                <div className="between">
                  Worker <code>{shorten(chosen.worker)}</code>
                </div>
              )}
              {chosen.delivery && (
                <div className="between">
                  Delivery digest{" "}
                  <code title={chosen.delivery}>
                    {shorten(chosen.delivery)}
                  </code>
                </div>
              )}
              {audit && (
                <div className="between">
                  Compliance <span className="badge Paid">Demo verified</span>
                </div>
              )}
            </div>
            {meta(chosen).url && chosen.delivery && (
              <a target="_blank" rel="noreferrer" href={meta(chosen).url}>
                Open{" "}
                {meta(chosen).url === "https://stellar.org/learn"
                  ? "sample "
                  : ""}
                delivery <ExternalLink size={15} />
              </a>
            )}
            {receipt(chosen) && (
              <a
                href={explorer(receipt(chosen))}
                target="_blank"
                rel="noreferrer"
              >
                View {chosen.payout ? "payout" : "transaction"} on Stellar
                Expert <ArrowUpRight size={16} />
              </a>
            )}
            {controls(chosen)}
          </div>
        </Modal>
      )}
      {busy && (
        <div className="busy" role="status">
          <div>
            <LoaderCircle size={24} className="spin" />
            <b>{copy[busy]}</b>
            <p>
              {busy === "pay"
                ? "Waiting for three ledger confirmations."
                : "Waiting for the Stellar network."}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
