"use client";

import { useEffect, useMemo, useState } from "react";
import { validateMatch, type GameScore } from "@/lib/domain/validation";

type Cell = string;
type GameInput = { a: Cell; b: Cell };

const EMPTY: GameInput[] = [
  { a: "", b: "" },
  { a: "", b: "" },
  { a: "", b: "" },
];

function fromScores(scores?: GameScore[]): GameInput[] {
  if (!scores || scores.length === 0) return EMPTY.map((g) => ({ ...g }));
  const rows = scores.map((s) => ({ a: String(s.a), b: String(s.b) }));
  while (rows.length < 3) rows.push({ a: "", b: "" });
  return rows;
}

/** Collect started rows + flag partials. */
function collect(rows: GameInput[]): {
  games: GameScore[];
  partial: boolean;
} {
  const games: GameScore[] = [];
  let partial = false;
  for (const r of rows) {
    const aEmpty = r.a.trim() === "";
    const bEmpty = r.b.trim() === "";
    if (aEmpty && bEmpty) continue;
    if (aEmpty || bEmpty) {
      partial = true;
      continue;
    }
    games.push({ a: Number(r.a), b: Number(r.b) });
  }
  return { games, partial };
}

export function ScoreModal({
  open,
  teamA,
  teamB,
  initial,
  pending = false,
  onSave,
  onCancel,
}: {
  open: boolean;
  teamA: string;
  teamB: string;
  initial?: GameScore[];
  pending?: boolean;
  onSave: (scores: GameScore[]) => void;
  onCancel: () => void;
}) {
  const [rows, setRows] = useState<GameInput[]>(() => fromScores(initial));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  const evald = useMemo(() => {
    const { games, partial } = collect(rows);
    if (games.length === 0) return { ok: false as const, reason: "" };
    if (partial)
      return {
        ok: false as const,
        reason: "Fill both scores in every game you start.",
      };
    const v = validateMatch(games);
    if (!v.ok) return { ok: false as const, reason: v.reason };
    return { ok: true as const, games, winnerSide: v.winnerSide };
  }, [rows]);

  if (!open) return null;

  function setCell(i: number, side: "a" | "b", value: string) {
    setRows((prev) => {
      const next = prev.map((r) => ({ ...r }));
      next[i][side] = value.replace(/[^0-9]/g, "").slice(0, 2);
      return next;
    });
  }

  const winnerName =
    evald.ok && evald.winnerSide === "a" ? teamA : evald.ok ? teamB : "";

  return (
    <div
      className="overlay on"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label="Enter result">
        <div className="m-title">Enter result</div>
        <div className="sc-grid">
          <div className="sc-head">
            <span />
            <span className="t">{teamA}</span>
            <span className="t">{teamB}</span>
          </div>
          {rows.map((r, n) => (
            <div className="g-row" key={n}>
              <span className="gl">
                Game {n + 1}
                {n === 2 ? " (if needed)" : ""}
              </span>
              <input
                className="gin ga"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                placeholder="–"
                value={r.a}
                onChange={(e) => setCell(n, "a", e.target.value)}
                disabled={pending}
              />
              <input
                className="gin gb"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                placeholder="–"
                value={r.b}
                onChange={(e) => setCell(n, "b", e.target.value)}
                disabled={pending}
              />
            </div>
          ))}
        </div>
        <div className="sc-result">
          {evald.ok ? `${winnerName} win` : ""}
        </div>
        <div className="sc-error">{evald.ok ? "" : evald.reason}</div>
        <div className="m-foot">
          <button className="btn btn-ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!evald.ok || pending}
            onClick={() => evald.ok && onSave(evald.games)}
          >
            {pending ? "Saving…" : "Save result"}
          </button>
        </div>
      </div>
    </div>
  );
}
