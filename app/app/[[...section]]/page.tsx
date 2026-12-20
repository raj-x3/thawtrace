"use client";
import { useState, useEffect, useRef } from "react";
import { get, set } from "idb-keyval";
import useSWR from "swr";
import { motion, MotionConfig } from "motion/react";
import {
  PanelLeft,
  Layers,
  LayoutDashboard,
  Package,
  FlaskConical,
  Waypoints,
  Truck,
  Files,
  BookOpen,
  Settings,
  Search,
  Bell,
  CircleHelp,
  ChevronDown,
  ChevronRight,
  Building2,
  RefreshCw,
  CalendarDays,
  X,
  Database,
  ShieldCheck,
} from "lucide-react";
import { seed, DB, analyze, Context, alerts, now } from "@/lib/core";
import {
  checkAwsStatus,
  getAuthConfig,
  getSessionToken,
  clearSessionToken,
  startCognitoLogin,
  buildCognitoLogoutUrl,
  type AwsStatus,
  type PublicAuthConfig,
} from "@/lib/aws-client";
import { Dashboard, Attention } from "@/components/dashboard";
import { Records } from "@/components/records";
import { Lab } from "@/components/lab";
import { Passport } from "@/components/documents";
const titles = [
  "Command Center",
  "Shipments",
  "Evidence Lab",
  "Incident Intelligence",
  "Assets & Custody",
  "Reports",
  "Product Profiles",
  "Settings",
  "Attention required",
  "Thermal Passport",
];
const icons = [
  LayoutDashboard,
  Package,
  FlaskConical,
  Waypoints,
  Truck,
  Files,
  BookOpen,
  Settings,
];
const roles = [
  "QA Manager",
  "Operations Manager",
  "Operator",
  "External Inspector",
];
const paths = [
  "",
  "shipments",
  "evidence",
  "incidents",
  "assets",
  "reports",
  "profiles",
  "settings",
  "attention",
  "passport",
];
const key = "thawtrace-v1";
export default function Home() {
  const {
    data: d,
    error,
    mutate,
  } = useSWR<DB>(key, async () => (await get(key)) ?? seed(), {
    revalidateOnFocus: false,
  });
  const [route, R] = useState("0"),
    [small, S] = useState(false),
    [mobile, M] = useState(false),
    [modal, O] = useState(""),
    [q, Q] = useState(""),
    [role, U] = useState(0),
    [stamp, T] = useState(""),
    [msg, N] = useState(""),
    [awsStatus, setAwsStatus] = useState<AwsStatus>({
      configured: false,
      connected: false,
      mode: "demo",
      message: "Checking AWS configuration…",
    }),
    [awsToken, setAwsToken] = useState(""),
    [testingAws, setTestingAws] = useState(false),
    [authCfg, setAuthCfg] = useState<PublicAuthConfig | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const token = getSessionToken();
    if (token) setAwsToken(token);
    checkAwsStatus(token).then(setAwsStatus);
    getAuthConfig().then(setAuthCfg);
  }, []);
  useEffect(() => {
    const sync = () => {
      const [section, item = "", tab = ""] = location.pathname
        .split("/")
        .slice(2);
      const index = paths.indexOf(section || "");
      R(location.hash.slice(1) || `${Math.max(0, index)}/${item}/${tab}`);
      M(false);
      O("");
      window.scrollTo(0, 0);
    };
    sync();
    T(now());
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        O("Search");
      }
    };
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
      window.removeEventListener("keydown", k);
    };
  }, []);
  useEffect(() => {
    if (modal) {
      if (!dialog.current?.open) dialog.current?.showModal();
    } else {
      dialog.current?.close();
    }
    Q("");
  }, [modal]);
  useEffect(() => {
    if (msg) {
      const t = setTimeout(() => N(""), 3500);
      return () => clearTimeout(t);
    }
  }, [msg]);
  if (error)
    return (
      <button onClick={() => mutate()}>Local demo unavailable · Retry</button>
    );
  if (!d) return <center className="p-20">Loading THAWTRACE…</center>;
  const [page, id = "", tab = ""] = route.split("/"),
    p = +page || 0,
    go = (n: number, i = "", t = "") => {
      M(false);
      O("");
      const nextRoute = `${n}/${i}/${t}`;
      if (route === nextRoute) T(now());
      const path = [paths[n], i, t]
        .map(encodeURIComponent)
        .join("/")
        .replace(/\/+$/, "");
      history.pushState(null, "", path ? `/app/${path}` : "/app");
      R(nextRoute);
      window.scrollTo(0, 0);
    },
    list = d.ships.map((s) => analyze(s, d)),
    issues = alerts(d, list);
  const c: Context = {
    d,
    list,
    go,
    id,
    tab: (() => {
      try {
        return decodeURIComponent(tab);
      } catch {
        return tab.replaceAll("%20", " ");
      }
    })(),
    p,
    role,
    notify: N,
    save: async (change, text, n, i, options) => {
      const latest = (await get<DB>(key)) ?? d;
      const next: DB = {
        ...latest,
        ...change,
        activity: [
          { text, n, i, time: now(), actor: roles[role] },
          ...latest.activity,
        ],
      };
      try {
        await set(key, next);
        await mutate(next, false);
        N(options?.message || `${text} (simulated local storage)`);
        if (options?.navigate !== false) go(n, i, options?.tab || "");
        return true;
      } catch {
        N("Storage unavailable. Changes were not saved.");
        return false;
      }
    },
  };
  const choose = (v: number) => {
    U(v);
    go(v === 3 ? 9 : 0, v === 3 ? d.ships[0].id : "");
  };
  const selector = (
    <select
      aria-label="Demo role"
      value={role}
      onChange={(e) => choose(+e.target.value)}
    >
      {roles.map((x, j) => (
        <option key={x} value={j}>
          {x}
        </option>
      ))}
    </select>
  );
  if (p === 9 || role === 3 || route.startsWith("pass:"))
    return (
      <Passport
        c={c}
        selector={selector}
        token={route.startsWith("pass:") ? route.slice(5) : ""}
      />
    );
  const results = [
    ...list.map((x) => [1, x.id, x.profile.name + " · " + x.batch] as const),
    ...d.incidents.map((x) => [3, x.id, x.category + " · " + x.asset] as const),
    ...d.assets.map((x) => [4, x.id, x.type] as const),
    ...d.profiles.map((x) => [6, x.id, x.name] as const),
  ].filter((x) => x.join(" ").toLowerCase().includes(q.toLowerCase()));
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`shell ${small ? "small" : ""} ${mobile ? "mobile" : ""}`}
      >
        {mobile && (
          <button
            className="shade"
            aria-label="Dismiss navigation"
            onClick={() => M(false)}
          />
        )}
        <aside>
          <button className="brand" onClick={() => go(0)}>
            <Layers />
            <strong>THAWTRACE</strong>
          </button>
          <nav>
            {icons.map((Icon, j) => (
              <div key={j}>
                {[0, 5, 7].includes(j) && (
                  <small>
                    {j === 0 ? "Operations" : j === 5 ? "Management" : "System"}
                  </small>
                )}
                <button
                  title={titles[j]}
                  className={p === j ? "on" : ""}
                  onClick={() => go(j)}
                >
                  <Icon />
                  <span>{titles[j]}</span>
                  {j === 3 && <em>{d.incidents.length}</em>}
                </button>
              </div>
            ))}
          </nav>
          <button className="workspace" onClick={() => go(7)}>
            <Building2 />
            <span>
              Northstar Biologistics<small>Demo Workspace</small>
            </span>
          </button>
        </aside>
        <div className="body">
          <header>
            <button
              title="Toggle sidebar"
              onClick={() => (innerWidth < 960 ? M(!mobile) : S(!small))}
            >
              <PanelLeft />
            </button>
            <div className="crumb">
              Workspace <ChevronRight size={14} />
              <b>{titles[p]}</b>
            </div>
            <button className="search" onClick={() => O("Search")}>
              <Search />
              <span>Search anything…</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="bell"
              title="Notifications"
              onClick={() => O("Notifications")}
            >
              <Bell />
            </button>
            <button title="Help" onClick={() => O("Help")}>
              <CircleHelp />
            </button>
            <button className="user" onClick={() => O("Demo Workspace")}>
              <i>AM</i>
              <span>
                Alex Morgan<small>{roles[role]}</small>
              </span>
              <ChevronDown size={15} />
            </button>
          </header>
          <motion.main
            key={route + stamp}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
          >
            <div className="heading">
              <div>
                <h1>
                  {titles[p]}{" "}
                  <button className="demo" onClick={() => O("Demo Workspace")}>
                    <Database size={13} />
                    {awsStatus.connected ? "AWS Connected" : "Demo data"}
                  </button>
                </h1>
                <p>
                  {
                    [
                      "Monitor shipment integrity, investigate exceptions, and inspect the evidence network.",
                      "Track shipments and review recorded evidence.",
                      "Import, normalise, inspect, and validate temperature evidence.",
                      "Reconstruct incident exposure and identify potentially affected shipments across shared assets.",
                      "Inspect assignments, equipment and custody history.",
                      "Generate forensic reports and evidence manifests.",
                      "Synthetic handling specifications for demonstration only.",
                      "Northstar Biologistics · Local demo",
                      "Review recorded exceptions and missing evidence.",
                    ][p]
                  }
                </p>
              </div>
              {!p && (
                <div className="tools">
                  <span className="date">
                    <CalendarDays />
                    Jun 18, 2026
                  </span>
                  <button
                    className="btn"
                    title={"Last refreshed " + stamp}
                    onClick={async () => {
                      await mutate();
                      T(now());
                      N("Refreshed at " + now().slice(11, 19) + " UTC");
                    }}
                  >
                    <RefreshCw />
                    Refresh
                  </button>
                </div>
              )}
            </div>
            {p === 0 ? (
              <Dashboard c={c} stamp={stamp} />
            ) : p === 2 ? (
              <Lab c={c} />
            ) : p === 7 ? (
              <section className="pad">
                <h2>Demo Workspace</h2>
                <p>
                  Role simulation only, not authentication. Changes and original
                  files stay in this browser. Use synthetic data only.
                </p>
                {selector}
                <h2>AWS connection</h2>
                <p>
                  <b>
                    {awsStatus.connected
                      ? "AWS CONNECTED MODE"
                      : awsStatus.configured
                        ? "AWS CONFIGURED (not verified · Demo Mode active)"
                        : "DEMO MODE (AWS not configured)"}
                  </b>{" "}
                  — {awsStatus.message}
                </p>
                <p>
                  Bearer access tokens are held in memory only to test{" "}
                  <code>/api/aws/status</code> and are never saved to browser
                  storage. AWS credentials never reach the browser.
                </p>
                <div className="tools mb-3">
                  {authCfg?.enabled && (
                    <>
                      <button
                        className="primary"
                        onClick={() => startCognitoLogin(authCfg)}
                      >
                        Sign in with Cognito (PKCE)
                      </button>
                      {awsToken && (
                        <button
                          className="btn"
                          onClick={() => {
                            clearSessionToken();
                            setAwsToken("");
                            window.location.assign(
                              buildCognitoLogoutUrl(authCfg),
                            );
                          }}
                        >
                          Sign out
                        </button>
                      )}
                    </>
                  )}
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder="Bearer JWT token (session / in-memory)"
                    value={awsToken}
                    onChange={(e) => setAwsToken(e.target.value)}
                  />
                  <button
                    className="btn"
                    disabled={testingAws}
                    onClick={async () => {
                      setTestingAws(true);
                      const next = await checkAwsStatus(awsToken);
                      setAwsStatus(next);
                      setTestingAws(false);
                      N(next.message);
                    }}
                  >
                    {testingAws ? "Testing…" : "Test AWS connection"}
                  </button>
                </div>
                <div className="tools">
                  <button className="btn" onClick={() => O("Help")}>
                    Investigation guide
                  </button>
                  <button
                    className="btn"
                    onClick={async () => {
                      if (
                        !confirm(
                          "Reset all simulated demo records back to default seed data?",
                        )
                      )
                        return;
                      try {
                        const fresh = seed();
                        await set(key, fresh);
                        await mutate(fresh, false);
                        T(now());
                        N("Demo workspace reset to default synthetic records.");
                      } catch {
                        N("Storage unavailable. Reset failed.");
                      }
                    }}
                  >
                    Reset demo data
                  </button>
                </div>
              </section>
            ) : p === 8 ? (
              <Attention c={c} />
            ) : (
              <Records
                key={`${p}:${id === "review" || id.startsWith("status") ? id : ""}`}
                c={c}
              />
            )}
          </motion.main>
        </div>
        <dialog ref={dialog} onCancel={() => O("")}>
          <h2>
            {modal}
            <button aria-label="Close" onClick={() => O("")}>
              <X />
            </button>
          </h2>
          {modal === "Search" ? (
            <>
              <input
                autoFocus
                placeholder="Shipment, batch, incident, asset or profile"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              {results.map(([n, i, t]) => (
                <button className="row" key={n + i} onClick={() => go(n, i)}>
                  {i} · {t}
                </button>
              ))}
              {!results.length && "No matching records"}
            </>
          ) : modal === "Notifications" ? (
            issues.map((x) => (
              <button
                className="row"
                key={x.id + x.text}
                onClick={() => go(x.n, x.id)}
              >
                {x.id} · {x.text}
              </button>
            ))
          ) : modal === "Help" ? (
            <>
              <p>
                Start with R-17 in Incident Intelligence. Follow an assignment
                to the logger and compare the orange incident window with the
                product limits. Gaps mean evidence is missing, not that
                conditions were normal.
              </p>
              <p>
                SensorTrust checks recorded data, not sensor truth. A linked
                hash detects changes but cannot prove truthful input or prevent
                rewriting an unanchored chain. Qualified QA review is required.
              </p>
              <button className="primary" onClick={() => go(3, "INC-024")}>
                Investigate R-17
              </button>
            </>
          ) : (
            <>
              <ShieldCheck />
              <p>
                Northstar Biologistics · Synthetic data stored locally. Role
                selection simulates access only.
              </p>
              {selector}
            </>
          )}
        </dialog>
        {msg && <output>{msg}</output>}
      </div>
    </MotionConfig>
  );
}
