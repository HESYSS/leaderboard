"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type Row = {
  rank: number;
  user_id: number;
  username: string;
  total_score: number;
  average_score: number;
  last_activity: string | null;
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

type LeaderboardResponse = {
  page: number;
  limit: number;
  total: number;
  items: Row[];
};

type SearchResponse = {
  page: number;
  limit: number;
  total: number;
  items: Row[];
};

type RankResponse = {
  user_id: number;
  username: string;
  rank: number;
  total_score: number;
};

export default function Page() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<string>("Loading…");
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(total, startIndex + rows.length);

  const [query, setQuery] = useState<string>("");
  const [debouncedQuery, setDebouncedQuery] = useState<string>("");
  const searchAbortRef = useRef<AbortController | null>(null);

  const [modalUserId, setModalUserId] = useState<number | null>(null);
  const [modalData, setModalData] = useState<RankResponse | null>(null);
  const [modalStatus, setModalStatus] = useState<string>("");

  const inSearch = debouncedQuery.length > 0;

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  async function loadLeaderboard() {
    setStatus("Loading…");
    const started = performance.now();
    const res = await fetch(`${API_BASE}/leaderboard?page=${safePage}&limit=${pageSize}`, { cache: "no-store" });
    const ms = Math.round(performance.now() - started);
    if (!res.ok) {
      setStatus(`Failed: HTTP ${res.status}`);
      setRows([]);
      setTotal(0);
      return;
    }
    const data = (await res.json()) as LeaderboardResponse;
    setRows(data.items);
    setTotal(data.total);
    setStatus(`Loaded ${data.items.length} users in ${ms} ms`);
  }

  useEffect(() => {
    if (inSearch) return;
    loadLeaderboard().catch((e) => setStatus(String(e?.message ?? e)));
  }, [safePage, pageSize, inSearch]);

  useEffect(() => {
    if (!inSearch) return;

    const controller = new AbortController();
    searchAbortRef.current?.abort();
    searchAbortRef.current = controller;

    void (async () => {
      setStatus("Loading…");
      try {
        const res = await fetch(
          `${API_BASE}/users/search?q=${encodeURIComponent(debouncedQuery)}&page=${safePage}&limit=${pageSize}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as SearchResponse;
        setRows(data.items);
        setTotal(data.total);
        setStatus(`Found ${data.total} user(s)`);
      } catch (e: any) {
        if (e?.name === "AbortError") return;
        setRows([]);
        setTotal(0);
        setStatus(String(e?.message ?? e));
      }
    })();

    return () => controller.abort();
  }, [debouncedQuery, safePage, pageSize, inSearch]);

  useEffect(() => {
    const id = modalUserId;
    if (id == null) return;

    const controller = new AbortController();
    setModalData(null);
    setModalStatus("Loading…");

    void (async () => {
      try {
        const res = await fetch(`${API_BASE}/users/${id}/rank`, { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as RankResponse;
        setModalData(data);
        setModalStatus("");
      } catch (e: any) {
        if (e?.name === "AbortError") return;
        setModalStatus(String(e?.message ?? e));
      }
    })();

    return () => controller.abort();
  }, [modalUserId]);

  const top3ClassByRank = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of rows) {
      if (r.rank === 1) map.set(r.user_id, "top1");
      else if (r.rank === 2) map.set(r.user_id, "top2");
      else if (r.rank === 3) map.set(r.user_id, "top3");
    }
    return map;
  }, [rows]);

  return (
    <main className="container">
      <header className="header">
        <h1>Leaderboard — Top 100</h1>
        <nav className="nav">
          <Link className="pill" href="/load-test">
            Load test
          </Link>
        </nav>
      </header>

      <div className="card">
        <div className="toolbar">
          <small>{status}</small>
          <div className="row">
            <div className="search">
              <span style={{ color: "var(--muted)", fontSize: 12 }}>Search</span>
              <input
                value={query}
                placeholder="user id or username…"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
              {query.trim() ? (
                <button
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  Clear
                </button>
              ) : null}
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ color: "var(--muted)", fontSize: 12 }}>Page size</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  const next = Number.parseInt(e.target.value, 10);
                  setPageSize(next);
                  setPage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>

            <button onClick={() => void loadLeaderboard()} disabled={inSearch}>
              Refresh
            </button>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th className="rank">Rank</th>
                <th>User</th>
                <th className="num">Total</th>
                <th className="num">Avg</th>
                <th>Last</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const topClass = top3ClassByRank.get(r.user_id) ?? "";
                return (
                  <tr
                    key={r.user_id}
                    className={topClass}
                    style={{ cursor: "pointer" }}
                    onClick={() => setModalUserId(r.user_id)}
                    title="Click to view rank"
                  >
                    <td className="rank">#{r.rank}</td>
                    <td>{r.username}</td>
                    <td className="num">{r.total_score}</td>
                    <td className="num">{Number(r.average_score).toFixed(2)}</td>
                    <td>{r.last_activity ? new Date(r.last_activity).toLocaleString() : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <small className="mono">
            Showing {total === 0 ? 0 : startIndex + 1}–{endIndex} of {total}
          </small>
          <div className="row">
            <button disabled={safePage <= 1} onClick={() => setPage(1)}>
              First
            </button>
            <button disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Prev
            </button>
            <small className="mono">
              Page {safePage} / {totalPages}
            </small>
            <button disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              Next
            </button>
            <button disabled={safePage >= totalPages} onClick={() => setPage(totalPages)}>
              Last
            </button>
          </div>
        </div>
      </div>

      {modalUserId != null ? (
        <div className="modalOverlay" onClick={() => setModalUserId(null)} role="presentation">
          <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modalHeader">
              <strong>User rank</strong>
              <button onClick={() => setModalUserId(null)}>Close</button>
            </div>
            <div className="modalBody">
              {modalStatus ? <small style={{ color: "var(--muted)" }}>{modalStatus}</small> : null}
              {modalData ? (
                <>
                  <div className="kv">
                    <div>User ID</div>
                    <div className="mono">{modalData.user_id}</div>
                  </div>
                  <div className="kv">
                    <div>Username</div>
                    <div>{modalData.username}</div>
                  </div>
                  <div className="kv">
                    <div>Rank</div>
                    <div className="mono">#{modalData.rank}</div>
                  </div>
                  <div className="kv">
                    <div>Total score</div>
                    <div className="mono">{modalData.total_score}</div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

