"use client";

import { useMemo, useState } from "react";
import { CreateLeague } from "@/components/admin/stages/CreateLeague";
import type { LeagueDetail } from "@/lib/db/queries";
import { standingsFromDetail } from "@/lib/standings-view";

export function CompleteStage({ detail }: { detail: LeagueDetail }) {
  const [creating, setCreating] = useState(false);

  const teamName = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of detail.teams) m.set(t.id, t.displayName);
    return m;
  }, [detail.teams]);

  const standings = useMemo(() => standingsFromDetail(detail), [detail]);

  const final = detail.knockoutMatches.find((m) => m.bracketSlot === "F");
  const champion =
    final && final.status === "recorded" && final.winnerTeamId
      ? teamName.get(final.winnerTeamId) ?? null
      : null;

  if (creating) return <CreateLeague />;

  return (
    <div>
      <div className="done-hero">
        <svg
          className="ic"
          width="46"
          height="46"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6 4h12v3a6 6 0 0 1-12 0V4Z"
            stroke="#2347F0"
            strokeWidth="1.4"
          />
          <path
            d="M6 5H3v2a3 3 0 0 0 3 3 M18 5h3v2a3 3 0 0 1-3 3"
            stroke="#2347F0"
            strokeWidth="1.4"
          />
          <path
            d="M9 16h6v3H9z M8 20h8"
            stroke="#2347F0"
            strokeWidth="1.4"
          />
        </svg>
        <h2>League complete</h2>
        <p>
          Everything is locked and read-only, archived on the public site. You
          can now create the next league.
        </p>
      </div>

      {champion && (
        <div className="champ-banner">
          <div className="eb">★ CHAMPION</div>
          <div className="nm">{champion}</div>
        </div>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-h">Final group standings</div>
        {standings.map((row) => (
          <div className="st-row" key={row.teamId}>
            <span className="rk">{row.rank}</span>
            <span className="nm">{row.displayName}</span>
            <span className="pt">{row.points}</span>
          </div>
        ))}
      </div>

      <div className="actions" style={{ justifyContent: "center" }}>
        <button className="btn btn-ghost" onClick={() => setCreating(true)}>
          Create new league
        </button>
      </div>
    </div>
  );
}
