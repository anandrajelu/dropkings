"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ScoreModal } from "@/components/admin/ScoreModal";
import type { LeagueDetail, MatchWithGames } from "@/lib/db/queries";
import { standingsFromDetail } from "@/lib/standings-view";
import { qualifierCount, selectSeeds } from "@/lib/domain/bracket";
import type { GameScore } from "@/lib/domain/validation";
import { clearResult, recordResult } from "@/lib/actions/results";
import { setSeedOrder, startPlayoff } from "@/lib/actions/playoff";

export function ResultsStage({ detail }: { detail: LeagueDetail }) {
  const router = useRouter();
  const toast = useToast();
  const { league } = detail;

  const teamName = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of detail.teams) m.set(t.id, t.displayName);
    return m;
  }, [detail.teams]);

  const standings = useMemo(() => standingsFromDetail(detail), [detail]);
  const qc = qualifierCount(detail.teams.length);
  const seeding = useMemo(
    () => selectSeeds(standings, detail.teams.length),
    [standings, detail.teams.length],
  );

  const recorded = detail.groupMatches.filter(
    (m) => m.status === "recorded",
  ).length;
  const total = detail.groupMatches.length;
  const allRecorded = total > 0 && recorded === total;

  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<MatchWithGames | null>(null);
  const [confirmPlayoff, setConfirmPlayoff] = useState(false);

  function nameOf(id: string | null): string {
    return id ? teamName.get(id) ?? "—" : "—";
  }

  function scoreText(m: MatchWithGames): string {
    return m.games
      .map((g) => `${g.teamAPoints}–${g.teamBPoints}`)
      .join(", ");
  }

  function saveScore(scores: GameScore[]) {
    if (!editing) return;
    const id = editing.id;
    startTransition(async () => {
      const res = await recordResult(id, scores);
      if (res.ok) {
        setEditing(null);
        toast("Result saved");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  function clear(m: MatchWithGames) {
    startTransition(async () => {
      const res = await clearResult(m.id);
      if (res.ok) {
        toast("Result cleared");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  function doStartPlayoff() {
    setConfirmPlayoff(false);
    startTransition(async () => {
      const res = await startPlayoff(league.id, true);
      if (res.ok) {
        toast("Playoff started");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  const note = allRecorded
    ? seeding.ok
      ? "All matches in — ready for the playoff."
      : "Resolve the seeding tie below to continue."
    : `${total - recorded} match${total - recorded === 1 ? "" : "es"} left before the playoff can start.`;

  return (
    <div>
      <h1 className="h">Enter results</h1>
      <p className="hint">
        Tap a match to record per-game scores. Only legal best-of-3 results save
        — anything else is rejected. Standings update as you go.
      </p>

      <div className="res-cols">
        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-h">
            Fixtures · {recorded} of {total} recorded
          </div>
          <div>
            {detail.groupMatches.map((m, i) => {
              const isRec = m.status === "recorded";
              const a = nameOf(m.teamAId);
              const b = nameOf(m.teamBId);
              const winnerIsA = m.winnerTeamId === m.teamAId;
              return (
                <div className="res-row" data-recorded={isRec ? 1 : 0} key={m.id}>
                  <span className="rn">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <div className="res-teams">
                      {isRec ? (
                        <>
                          <span className={winnerIsA ? "w" : ""}>{a}</span> vs{" "}
                          <span className={!winnerIsA ? "w" : ""}>{b}</span>
                        </>
                      ) : (
                        <>
                          {a} vs {b}
                        </>
                      )}
                    </div>
                    {isRec && <div className="res-score">{scoreText(m)}</div>}
                  </div>
                  <div className="res-right">
                    <span className={`chip ${isRec ? "rec" : "np"}`}>
                      {isRec ? "Recorded" : "Not played"}
                    </span>
                    <button
                      className={`btn btn-sm ${isRec ? "btn-ghost" : "btn-primary"}`}
                      onClick={() => setEditing(m)}
                      disabled={pending}
                    >
                      {isRec ? "Edit" : "Enter"}
                    </button>
                    {isRec && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => clear(m)}
                        disabled={pending}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-h">Standings (live)</div>
          {standings.map((row) => {
            const qualifies = row.rank <= qc;
            const isCut = row.rank === qc;
            return (
              <div
                className={`st-row ${qualifies ? "q" : ""} ${isCut ? "cut" : ""}`}
                key={row.teamId}
              >
                <span className="rk">{row.rank}</span>
                <span
                  className="nm"
                  style={qualifies ? undefined : { color: "var(--muted)" }}
                >
                  {row.displayName}
                </span>
                <span className="pt">{row.points}</span>
              </div>
            );
          })}
          <p
            className="hint"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              marginTop: 14,
            }}
          >
            Top {qc} advance. Ties broken by game diff → point diff.
          </p>
        </div>
      </div>

      {allRecorded && !seeding.ok && (
        <SeedingResolver
          detail={detail}
          standings={standings}
          tiedTeamIds={seeding.needsManualRank ? seeding.tiedTeamIds : []}
          reason={seeding.ok ? "" : seeding.reason}
          pending={pending}
          onResolve={(orderedIds) =>
            startTransition(async () => {
              const res = await setSeedOrder(league.id, orderedIds);
              if (res.ok) {
                toast("Seeding order set");
                router.refresh();
              } else {
                toast(res.error, "err");
              }
            })
          }
        />
      )}

      <div className="actions">
        <div className="spacer" />
        <span className="cta-note">{note}</span>
        <button
          className="btn btn-primary"
          onClick={() => setConfirmPlayoff(true)}
          disabled={pending || !allRecorded || !seeding.ok}
        >
          Start playoff →
        </button>
      </div>

      <ScoreModal
        key={editing?.id ?? "none"}
        open={editing !== null}
        teamA={nameOf(editing?.teamAId ?? null)}
        teamB={nameOf(editing?.teamBId ?? null)}
        initial={editing?.games.map((g) => ({
          a: g.teamAPoints,
          b: g.teamBPoints,
        }))}
        pending={pending}
        onSave={saveScore}
        onCancel={() => setEditing(null)}
      />

      <ConfirmDialog
        open={confirmPlayoff}
        title="Start the playoff?"
        body="The group stage will close and the top qualifiers will be seeded into the bracket. This can't be undone."
        confirmLabel="Start playoff"
        pending={pending}
        onConfirm={doStartPlayoff}
        onCancel={() => setConfirmPlayoff(false)}
      />
    </div>
  );
}

function SeedingResolver({
  detail,
  standings,
  tiedTeamIds,
  reason,
  pending,
  onResolve,
}: {
  detail: LeagueDetail;
  standings: ReturnType<typeof standingsFromDetail>;
  tiedTeamIds: string[];
  reason: string;
  pending: boolean;
  onResolve: (orderedTeamIds: string[]) => void;
}) {
  const tiedSet = new Set(tiedTeamIds);
  const initialOrder = standings
    .filter((r) => tiedSet.has(r.teamId))
    .map((r) => r.teamId);
  const [order, setOrder] = useState<string[]>(initialOrder);

  const name = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of detail.teams) m.set(t.id, t.displayName);
    return m;
  }, [detail.teams]);

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = order.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  }

  if (order.length === 0) return null;

  return (
    <div className="card">
      <div className="card-h">Resolve seeding tie</div>
      <div className="tie-banner">{reason}</div>
      <div>
        {order.map((id, i) => (
          <div className="seed-row tied" key={id}>
            <span className="sd">#{i + 1}</span>
            <span className="nm">{name.get(id) ?? "—"}</span>
            <div className="reord">
              <button
                aria-label="Move up"
                onClick={() => move(i, -1)}
                disabled={pending || i === 0}
              >
                ↑
              </button>
              <button
                aria-label="Move down"
                onClick={() => move(i, 1)}
                disabled={pending || i === order.length - 1}
              >
                ↓
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="actions">
        <div className="spacer" />
        <button
          className="btn btn-primary"
          onClick={() => onResolve(order)}
          disabled={pending}
        >
          Set seeding order
        </button>
      </div>
    </div>
  );
}
