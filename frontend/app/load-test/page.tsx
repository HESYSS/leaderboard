"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? null;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export default function LoadTestPage() {
  const [total, setTotal] = useState(2000);
  const [concurrency, setConcurrency] = useState(50);
  const [uidMin, setUidMin] = useState(1);
  const [uidMax, setUidMax] = useState(100000);
  const [valMin, setValMin] = useState(1);
  const [valMax, setValMax] = useState(300);
  const [sent, setSent] = useState(0);
  const [ok, setOk] = useState(0);
  const [err, setErr] = useState(0);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const latenciesRef = useRef<number[]>([]);
  const stopRef = useRef(false);

  const stats = useMemo(() => {
    const lats = latenciesRef.current;
    const p50 = percentile(lats, 50);
    const p95 = percentile(lats, 95);
    const p99 = percentile(lats, 99);
    return { p50, p95, p99 };
  }, [sent, ok, err]);

  function log(line: string) {
    setLogs((prev) => [new Date().toLocaleTimeString() + " " + line, ...prev].slice(0, 200));
  }

  async function runOnce() {
    const body = { user_id: randInt(uidMin, uidMax), value: randInt(valMin, valMax) };
    const started = performance.now();
    const res = await fetch(`${API_BASE}/scores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const ms = performance.now() - started;
    return { ok: res.ok, status: res.status, ms };
  }

  async function start() {
    stopRef.current = false;
    setRunning(true);
    setSent(0);
    setOk(0);
    setErr(0);
    latenciesRef.current = [];

    log(`Start: total=${total} concurrency=${concurrency}`);

    let sentLocal = 0;
    let okLocal = 0;
    let errLocal = 0;

    async function worker() {
      while (!stopRef.current) {
        const next = sentLocal + 1;
        if (next > total) return;
        sentLocal = next;
        setSent(sentLocal);
        try {
          const r = await runOnce();
          latenciesRef.current.push(r.ms);
          if (r.ok) {
            okLocal += 1;
            setOk(okLocal);
          } else {
            errLocal += 1;
            setErr(errLocal);
          }
        } catch {
          errLocal += 1;
          setErr(errLocal);
        }
      }
    }

    try {
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      log(`Done. sent=${sentLocal} ok=${okLocal} err=${errLocal}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="container">
      <header className="header">
        <h1>Load test</h1>
        <nav className="nav">
          <Link className="pill" href="/">
            Leaderboard
          </Link>
        </nav>
      </header>

      <div className="card">
        <div className="toolbar">
          <small>
            Sends many <span className="mono">POST /scores</span> requests from the browser.
          </small>
          <div className="row">
            <button disabled={running} onClick={() => void start()}>
              Start
            </button>
            <button
              disabled={!running}
              onClick={() => {
                stopRef.current = true;
                log("Stop requested");
              }}
            >
              Stop
            </button>
          </div>
        </div>

        <div style={{ padding: 12, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
          <label style={{ display: "grid", gap: 6, color: "var(--muted)", fontSize: 12 }}>
            Total
            <input type="number" value={total} onChange={(e) => setTotal(Number(e.target.value))} />
          </label>
          <label style={{ display: "grid", gap: 6, color: "var(--muted)", fontSize: 12 }}>
            Concurrency
            <input type="number" value={concurrency} onChange={(e) => setConcurrency(Number(e.target.value))} />
          </label>
          <label style={{ display: "grid", gap: 6, color: "var(--muted)", fontSize: 12 }}>
            User ID min
            <input type="number" value={uidMin} onChange={(e) => setUidMin(Number(e.target.value))} />
          </label>
          <label style={{ display: "grid", gap: 6, color: "var(--muted)", fontSize: 12 }}>
            User ID max
            <input type="number" value={uidMax} onChange={(e) => setUidMax(Number(e.target.value))} />
          </label>
          <label style={{ display: "grid", gap: 6, color: "var(--muted)", fontSize: 12 }}>
            Score min
            <input type="number" value={valMin} onChange={(e) => setValMin(Number(e.target.value))} />
          </label>
          <label style={{ display: "grid", gap: 6, color: "var(--muted)", fontSize: 12 }}>
            Score max
            <input type="number" value={valMax} onChange={(e) => setValMax(Number(e.target.value))} />
          </label>
          <div />
          <div />
        </div>

        <div style={{ padding: 12, paddingTop: 0, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
          <div className="mono">Sent: {sent}</div>
          <div className="mono">OK: {ok}</div>
          <div className="mono">Err: {err}</div>
          <div className="mono">
            p50/p95/p99: {stats.p50 ? Math.round(stats.p50) : "-"} / {stats.p95 ? Math.round(stats.p95) : "-"} /{" "}
            {stats.p99 ? Math.round(stats.p99) : "-"} ms
          </div>
        </div>

        <div style={{ padding: 12, paddingTop: 0 }}>
          <pre
            style={{
              margin: 0,
              padding: 10,
              border: "1px solid var(--border)",
              borderRadius: 12,
              maxHeight: 260,
              overflow: "auto",
              background: "rgba(0,0,0,0.22)",
            }}
          >
            {logs.join("\n")}
          </pre>
        </div>
      </div>
    </main>
  );
}
