"use client";
import { Recovery } from "./recovery";
import { useEffect, useState, useRef } from "react";
import {
  Activity,
  ArrowUpRight,
  ArrowUpFromLine,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  Globe2,
  Layers,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  TimerReset,
  UserRound,
  UserRoundPlus,
  X,
  Zap,
} from "lucide-react";
import {
  Board,
  Task,
  belongs,
  explorer,
  short,
  tag,
} from "../lib/presentation";
import {
  Badge,
  Batch,
  CopyButton,
  Events,
  IconButton,
  Metrics,
  Modal,
  TimeLeft,
} from "./components";
import {
  languages,
  locales,
  translator,
  duration,
  type Locale,
  type Word,
} from "../lib/i18n";
import deployment from "../lib/deployment.json";
const statuses = [
  "Paying",
  "Submitted",
  "Claimed",
  "Open",
  "Paid",
  "Reclaimed",
] as const;
const seconds = () => Math.floor(Date.now() / 1000);
const storage = "orbit:" + deployment.contract;
const tabs = { tasks: LayoutDashboard, activity: Activity, audit: ShieldCheck };
type Tab = keyof typeof tabs;
const messages: Word[] = [
  "network",
  "denied",
  "invalidInvite",
  "ownInvite",
  "invalid",
  "locked",
  "full",
  "conflict",
  "pending",
];
export default function Home() {
  const [data, setData] = useState<Board>(),
    [locale, setLocale] = useState<Locale>("en");
  const [busy, setBusy] = useState("refresh"),
    [error, setError] = useState<Word>(),
    [modal, setModal] = useState(""),
    [now, setNow] = useState(0);
  const [hidden, setHidden] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState<Word>("all"),
    [notice, setNotice] = useState(false),
    [tab, setTab] = useState<Tab>("tasks");
  const [accessLink, setAccessLink] = useState(""),
    [synced, setSynced] = useState(0);
  const token = useRef(""),
    gate = useRef(false),
    last = useRef(0),
    languageMenu = useRef<HTMLDetailsElement>(null);
  const t = translator(locale);
  const client = data?.role === "client",
    worker = data?.role === "worker",
    audit = data?.role === "auditor" || tab === "audit";
  const close = () => setModal("");
  const jobs = data?.jobs ?? [];
  const chosen = jobs.find((j) => String(j.id) === modal);
  const visible = jobs
    .filter(
      (j) =>
        (filter === "all" ||
          (filter === "mine" && j.mine) ||
          filter === j.status) &&
        (j.name + " " + tag(j.id))
          .toLocaleLowerCase(locale)
          .includes(query.trim().toLocaleLowerCase(locale)),
    )
    .sort(
      (a, b) =>
        statuses.indexOf(a.status) - statuses.indexOf(b.status) || b.id - a.id,
    );
  const money = (n: number) =>
    hidden
      ? "••••"
      : (n / 1e7).toLocaleString(locale, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  function changeTab(next: Tab) {
    setTab(next);
    setQuery("");
    setFilter("all");
    setHidden(next === "audit" || data?.role === "auditor");
  }
  async function run(
    action: string,
    fields: Record<string, unknown> = {},
    quiet = false,
  ) {
    if (gate.current) {
      if (!quiet) setError("conflict");
      return;
    }
    gate.current = true;
    if (!quiet) {
      setBusy(action);
      setNotice(false);
      setError(undefined);
      close();
    }
    try {
      const r = await fetch("/api/orbit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, token: token.current, ...fields }),
      });
      const result = await r.json();
      if (!r.ok) {
        if (!quiet || r.status >= 400)
          setError(messages.includes(result.error) ? result.error : "network");
        return;
      }
      if (action === "invite") {
        setAccessLink(window.location.origin + "/#join=" + result.token);
        setModal(String(fields.role));
        return;
      }
      if (result.role === "auditor" && !data) setHidden(true);
      setSynced(Date.now());
      setData(result);
      if (action !== "refresh" && !quiet) {
        setQuery("");
        setFilter("all");
        setNotice(true);
      }
    } catch {
      setError("network");
    } finally {
      gate.current = false;
      setBusy("");
    }
  }
  useEffect(() => {
    const saved = localStorage.getItem("orbit.locale") as Locale;
    if (locales.includes(saved)) setLocale(saved);
    if (location.hash.startsWith("#join=")) {
      sessionStorage.setItem(storage, location.hash.slice(6));
      history.replaceState(null, "", "/");
    }
    token.current = sessionStorage.getItem(storage) || "";
    setNow(seconds());
    void run("refresh");
    const interval = setInterval(() => setNow(seconds()), 1000);
    const away = (e: MouseEvent) => {
      if (
        languageMenu.current &&
        !languageMenu.current.contains(e.target as Node)
      )
        languageMenu.current.open = false;
    };
    document.addEventListener("click", away);
    return () => {
      clearInterval(interval);
      document.removeEventListener("click", away);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  useEffect(() => {
    if (!data || !now || busy || now < last.current + 12) return;
    const expired = jobs.find(
      (j) => j.status === "Claimed" && j.until + 2 <= now,
    );
    if (
      expired &&
      data.role !== "auditor" &&
      !jobs.some((j) => j.status === "Paying")
    ) {
      last.current = now;
      void run("reclaim", { id: expired.id }, true);
      return;
    }
    if (
      !document.hidden &&
      !modal &&
      now * 1000 - synced > 30000 &&
      (jobs.length || !client)
    ) {
      last.current = now;
      void run("refresh", {}, true);
    }
  }, [now]);
  const resetHome = () => {
    sessionStorage.removeItem(storage);
    window.location.reload();
  };
  const create = (
    <button
      className="primary"
      onClick={() => setModal("batch")}
      disabled={!data || jobs.length >= 40}
    >
      <Plus />
      {t("new")}
    </button>
  );
  const openInvite = (role: string) => run("invite", { role });
  const renderLinks = (
    <div className="invites">
      {(["worker", "auditor"] as const).map((r) => (
        <button key={r} onClick={() => openInvite(r)}>
          <span className={"symbol " + r}>
            {r === "worker" ? <UserRound /> : <ShieldCheck />}
          </span>
          <span>
            <b>{t(r)}</b>
            <small>{t(r === "worker" ? "workerHint" : "auditHint")}</small>
          </span>
          <Link2 />
        </button>
      ))}
    </div>
  );
  const accountId = data?.worker || data?.owner;
  const who = accountId && (
    <div className="stack">
      {[...new Set([accountId, data?.owner, deployment.contract])].map(
        (id) =>
          id && (
            <div className="address" key={id}>
              <span>
                {t(
                  id === deployment.contract
                    ? "contract"
                    : id === data?.owner
                      ? "client"
                      : "worker",
                )}
              </span>
              <code dir="ltr">{id}</code>
              <div className="row">
                <CopyButton value={id} t={t} />
                <a
                  href={explorer(
                    id,
                    id === deployment.contract ? "contract" : "account",
                  )}
                  target="_blank"
                  rel="noreferrer"
                  title={t("explorer")}
                  aria-label={t("explorer")}
                >
                  <ArrowUpRight />
                </a>
              </div>
            </div>
          ),
      )}
      <p>{t("security")}</p>
      <Recovery t={t} token={token.current} storage={storage} />
      {token.current && (
        <button className="secondary" onClick={resetHome}>
          <LayoutDashboard />
          {t("workspace")}
        </button>
      )}
    </div>
  );
  function controls(j: Task) {
    if (audit) return null;
    const id = j.id;
    if (j.status === "Claimed" && now >= j.until)
      return (
        <button className="primary" onClick={() => run("reclaim", { id })}>
          <TimerReset />
          {t("reclaim")}
        </button>
      );
    if (client) {
      if (j.status === "Submitted" || j.status === "Paying")
        return (
          <button className="primary" onClick={() => run("pay", { id })}>
            <Zap />
            {t(j.status === "Paying" ? "resume" : "pay")} ·{" "}
            <bdi>{(j.amount / 1e7).toLocaleString(locale)} XLM</bdi>
          </button>
        );
      if (j.status === "Reclaimed")
        return (
          <button className="primary" onClick={() => run("reopen", { id })}>
            <RotateCcw />
            {t("reopen")}
          </button>
        );
      if (j.status === "Open")
        return (
          <>
            <button className="primary" onClick={() => openInvite("worker")}>
              <UserRoundPlus />
              {t("invite")} · {t("worker")}
            </button>
            <button className="secondary" onClick={() => run("cancel", { id })}>
              {t("cancel")}
            </button>
          </>
        );
    }
    if (worker && data) {
      if (j.status === "Open")
        return (
          <button
            className="primary"
            disabled={data.score < j.tier}
            onClick={() => run("claim", { id })}
          >
            {data.score < j.tier ? <LockKeyhole /> : <Check />}
            {t(data.score < j.tier ? "locked" : "claim")}
          </button>
        );
      if (j.status === "Claimed" && j.mine)
        return (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("submit", {
                id,
                url: String(new FormData(e.currentTarget).get("url")),
              });
            }}
          >
            <label>
              {t("delivery")}
              <input
                required
                type="url"
                pattern="https://.+"
                name="url"
                dir="ltr"
                placeholder="https://"
                maxLength={800}
              />
            </label>
            <button className="primary">
              <ArrowUpFromLine />
              {t("submit")}
            </button>
          </form>
        );
    }
  }
  const heading =
    tab === "activity"
      ? "activity"
      : audit
        ? "audit"
        : worker
          ? "market"
          : "title";
  return (
    <>
      <header>
        <div className="wrap nav">
          <button className="brand" onClick={() => changeTab("tasks")}>
            <img src="/logo.svg" width="43" height="43" alt="" />
            OrbitClear
          </button>
          <nav aria-label={t("workspace")}>
            {(Object.keys(tabs) as Tab[])
              .filter((k) => k !== "audit" || client)
              .map((k) => {
                const Icon = tabs[k];
                return (
                  <button
                    key={k}
                    aria-pressed={tab === k}
                    onClick={() => changeTab(k)}
                  >
                    <Icon />
                    {t(k === "tasks" && data?.role === "auditor" ? "audit" : k)}
                  </button>
                );
              })}
          </nav>
          <div className="navright">
            <a
              className="network"
              target="_blank"
              rel="noreferrer"
              href={explorer(deployment.contract, "contract")}
              title={t("testnet")}
            >
              <i />
              Stellar Testnet
            </a>
            <details
              ref={languageMenu}
              className="languages"
              onKeyDown={(e) => {
                if (e.key === "Escape") e.currentTarget.open = false;
              }}
            >
              <summary aria-label={t("language")} title={t("language")}>
                <Globe2 />
                <span>{languages[locale]}</span>
                <ChevronDown size={13} />
              </summary>
              <div>
                {locales.map((l) => (
                  <button
                    key={l}
                    lang={l}
                    onClick={() => {
                      setLocale(l);
                      localStorage.setItem("orbit.locale", l);
                      languageMenu.current!.open = false;
                    }}
                  >
                    {languages[l]}
                    {l === locale && <Check />}
                  </button>
                ))}
              </div>
            </details>
            <button
              className="profile"
              title={t("account")}
              aria-label={t("account")}
              onClick={() => setModal("account")}
              disabled={!data}
            >
              {worker ? (
                <UserRound />
              ) : data?.role === "auditor" ? (
                <ShieldCheck />
              ) : (
                <BriefcaseBusiness />
              )}
              <span>{data ? t(data.role) : "…"}</span>
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading between">
          <h1>{t(heading)}</h1>
          <div className="row">
            <IconButton
              className="secondary"
              label={t("refresh")}
              onClick={() => run("refresh")}
              disabled={!!busy}
            >
              <RefreshCw className={busy === "refresh" ? "spin" : ""} />
            </IconButton>
            {client && !audit && (
              <>
                <button
                  className="secondary invite"
                  title={t("invite")}
                  aria-label={t("invite")}
                  onClick={() => setModal("invite")}
                >
                  <UserRoundPlus />
                  <span>{t("invite")}</span>
                </button>
                {create}
              </>
            )}
          </div>
        </div>
        {(error || notice) && (
          <div className={"notice " + (error ? "error" : "")} role="status">
            {error ? <CircleAlert /> : <Check />}
            <span>{t(error || "confirmed")}</span>
            {(error === "invalidInvite" || error === "ownInvite") && (
              <button onClick={resetHome}>{t("workspace")}</button>
            )}
            <IconButton
              label={t("close")}
              onClick={() => {
                setError(undefined);
                setNotice(false);
              }}
            >
              <X />
            </IconButton>
          </div>
        )}
        {!data ? (
          <div className="panel empty">
            {busy ? (
              <>
                <LoaderCircle className="spin" />
                {t("loading")}
              </>
            ) : (
              <button className="secondary" onClick={() => run("refresh")}>
                <RefreshCw />
                {t("refresh")}
              </button>
            )}
          </div>
        ) : (
          <>
            {tab !== "activity" && (
              <Metrics
                data={data}
                locale={locale}
                t={t}
                money={money}
                hidden={hidden}
                hide={() => setHidden(!hidden)}
              />
            )}
            <div className="columns">
              <section className="panel board">
                {tab === "activity" ? (
                  <>
                    <div className="toolbar">
                      <h2>
                        {t("activity")}{" "}
                        <small>
                          {data.events.length.toLocaleString(locale)}
                        </small>
                      </h2>
                    </div>
                    <Events items={data.events} t={t} locale={locale} />
                  </>
                ) : (
                  <>
                    <div className="toolbar between">
                      <h2>
                        {t("tasks")}{" "}
                        <small>{jobs.length.toLocaleString(locale)}</small>
                      </h2>
                      <div className="row filterbar">
                        <label className="search">
                          <Search />
                          <input
                            aria-label={t("search")}
                            placeholder={t("search")}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                          />
                        </label>
                        <select
                          aria-label={t("status")}
                          value={filter}
                          onChange={(e) => setFilter(e.target.value as Word)}
                        >
                          <option value="all">{t("all")}</option>
                          {worker && <option value="mine">{t("mine")}</option>}
                          {statuses.map((s) => (
                            <option key={s} value={s}>
                              {t(s)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {visible.length ? (
                      <div className="scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>{t("task")}</th>
                              <th>{t("status")}</th>
                              <th>{t("reward")}</th>
                              <th>{t(audit ? "activity" : "time")}</th>
                              <th />
                            </tr>
                          </thead>
                          <tbody>
                            {visible.map((j) => {
                              const receipt =
                                j.payout ||
                                data.events.find((e) => belongs(j.id, e))?.hash;
                              return (
                                <tr
                                  key={j.id}
                                  onClick={() => setModal(String(j.id))}
                                >
                                  <td>
                                    <button className="task" title={j.name}>
                                      <span className="symbol">
                                        {j.status === "Submitted" ? (
                                          <FileCheck2 />
                                        ) : worker && j.tier > data.score ? (
                                          <LockKeyhole />
                                        ) : (
                                          <Layers />
                                        )}
                                      </span>
                                      <span>
                                        <b dir="auto">{j.name}</b>
                                        <small>
                                          <bdi>{tag(j.id)}</bdi> · {t("tier")}{" "}
                                          {j.tier.toLocaleString(locale)}
                                        </small>
                                      </span>
                                    </button>
                                  </td>
                                  <td>
                                    <Badge job={j} t={t} />
                                  </td>
                                  <td className="money" dir="ltr">
                                    {money(j.amount)} <small>XLM</small>
                                  </td>
                                  <td>
                                    {audit && receipt ? (
                                      <a
                                        href={explorer(receipt)}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <code dir="ltr">{short(receipt)}</code>
                                        <ArrowUpRight />
                                      </a>
                                    ) : (
                                      <TimeLeft
                                        job={j}
                                        now={now}
                                        locale={locale}
                                      />
                                    )}
                                  </td>
                                  <td>
                                    <ChevronRight className="arrow" />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="empty">
                        <div className="emptyMark">
                          <div />
                          <div />
                          <span>
                            {jobs.length ? <Search /> : <FilePlus2 />}
                          </span>
                        </div>
                        <h3>{t(jobs.length ? "noResults" : "empty")}</h3>
                        {jobs.length ? (
                          <button
                            className="secondary"
                            onClick={() => {
                              setFilter("all");
                              setQuery("");
                            }}
                          >
                            {t("all")}
                          </button>
                        ) : client && !audit ? (
                          <>
                            <p>{t("start")}</p>
                            {create}
                          </>
                        ) : (
                          <IconButton
                            label={t("refresh")}
                            onClick={() => run("refresh")}
                          >
                            <RefreshCw />
                          </IconButton>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
              <aside>
                {client && !audit && (
                  <section className="panel">
                    <h2>{t("access")}</h2>
                    {renderLinks}
                  </section>
                )}
                <section className="panel">
                  <h2>{t("account")}</h2>
                  <div className="summaryRows">
                    {[
                      [worker ? "worker" : "client", accountId],
                      [
                        worker ? "client" : "contract",
                        worker ? data.owner : deployment.contract,
                      ],
                    ].map(
                      ([k, id]) =>
                        id && (
                          <div key={id} className="between">
                            <span>{t(k as Word)}</span>
                            <div className="row">
                              <code dir="ltr">{short(id)}</code>
                              <CopyButton value={id} t={t} />
                            </div>
                          </div>
                        ),
                    )}
                  </div>
                  {worker && <p>{t(data.score ? "sponsored" : "locked")}</p>}
                  {audit && <p>{t("auditHint")}</p>}
                  <a
                    className="explorer"
                    href={explorer(deployment.contract, "contract")}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t("explorer")}
                    <ArrowUpRight />
                  </a>
                </section>
              </aside>
            </div>
            {tab !== "activity" && !!data.events.length && (
              <details className="panel log">
                <summary>
                  <Activity />
                  {t("activity")}{" "}
                  <small>{data.events.length.toLocaleString(locale)}</small>
                  <ChevronDown />
                </summary>
                <Events t={t} locale={locale} items={data.events} />
              </details>
            )}
            <footer>
              <span>
                <i />
                Stellar Testnet
              </span>
              <span>{audit ? t("auditHint") : t("auto")}</span>
              <a
                href="https://github.com/xkoo115/orbitclear"
                target="_blank"
                rel="noreferrer"
              >
                GitHub <ArrowUpRight />
              </a>
            </footer>
          </>
        )}
      </main>
      {modal === "batch" && (
        <Modal title={t("new")} t={t} close={close}>
          <Batch
            limit={40 - jobs.length}
            locale={locale}
            t={t}
            save={(draft) =>
              run("create", { ...draft, first: jobs.length + 1 })
            }
          />
        </Modal>
      )}
      {modal === "account" && (
        <Modal title={t("account")} close={close} t={t}>
          {who}
        </Modal>
      )}
      {modal === "invite" && (
        <Modal title={t("invite")} close={close} t={t}>
          {renderLinks}
        </Modal>
      )}
      {(modal === "worker" || modal === "auditor") && (
        <Modal title={t("invite") + " · " + t(modal)} close={close} t={t}>
          <div className="stack">
            <p>{t(modal === "worker" ? "workerHint" : "auditHint")}</p>
            <div className="row linkbox">
              <Link2 />
              <span dir="ltr">{location.host}/…</span>
              <CopyButton value={accessLink} t={t} />
            </div>
            <p>{t("linkHint")}</p>
          </div>
        </Modal>
      )}
      {chosen && data && (
        <Modal title={tag(chosen.id)} t={t} close={close}>
          <div className="stack">
            <Badge job={chosen} t={t} />
            <h2 dir="auto">{chosen.name}</h2>
            {!audit && <p dir="auto">{chosen.details}</p>}
            <div className="summary stack">
              <div className="between">
                {t("reward")} <b dir="ltr">{money(chosen.amount)} XLM</b>
              </div>
              <div className="between">
                {t("tier")} <b>{chosen.tier.toLocaleString(locale)}</b>
              </div>
              <div className="between">
                {t("deadline")} <b>{duration(chosen.ttl, locale)}</b>
              </div>
              {chosen.status === "Claimed" && (
                <TimeLeft job={chosen} now={now} locale={locale} />
              )}
              {chosen.worker && (
                <div className="between">
                  {t("worker")} <code dir="ltr">{short(chosen.worker)}</code>
                </div>
              )}
              {chosen.delivery && (
                <div className="between">
                  {t("digest")}{" "}
                  <div className="row">
                    <code dir="ltr">{short(chosen.delivery)}</code>
                    <CopyButton value={chosen.delivery} t={t} />
                  </div>
                </div>
              )}
            </div>
            {chosen.url && !audit && (
              <a href={chosen.url} target="_blank" rel="noreferrer nofollow">
                {t("delivery")} · <bdi>{new URL(chosen.url).host}</bdi>
                <ExternalLink />
              </a>
            )}
            {controls(chosen)}
            <Events
              t={t}
              locale={locale}
              items={data.events.filter((e) => belongs(chosen.id, e))}
            />
          </div>
        </Modal>
      )}
      {busy && busy !== "refresh" && (
        <div className="busy" role="status">
          <div>
            <LoaderCircle className="spin" />
            <b>{t(busy === "invite" ? "loading" : "confirming")}</b>
            {busy === "pay" && <p>{t("Paying")} · Stellar Testnet</p>}
          </div>
        </div>
      )}
    </>
  );
}
