"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ScoreModal } from "@/components/admin/ScoreModal";
import type { LeagueDetail, MatchWithGames } from "@/lib/db/queries";
import type { GameScore } from "@/lib/domain/validation";
import { clearResult, recordResult } from "@/lib/actions/results";
import { markComplete } from "@/lib/actions/league";

export function PlayoffStage({ detail }: { detail: LeagueDetail }) {
  const router = useRouter();
  const toast = useToast();
  const { league } = detail;

  const teamName = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of detail.teams) m.set(t.id, t.displayName);
    return m;
  }, [detail.teams]);

  const bySlot = useMemo(() => {
    const m = new Map<string, MatchWithGames>();
    for (const k of detail.knockoutMatches) {
      if (k.bracketSlot) m.set(k.bracketSlot, k);
    }
    return m;
  }, [detail.knockoutMatches]);

  const sf1 = bySlot.get("SF1");
  const sf2 = bySlot.get("SF2");
  const final = bySlot.get("F");

  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<MatchWithGames | null>(null);
  const [confirmComplete, setConfirmComplete] = useState(false);

  function nameOf(id: string | null | undefined): string {
    return id ? teamName.get(id) ?? "—" : "—";
  }

  function gamesWon(m: MatchWithGames, side: "a" | "b"): number {
    return m.games.filter((g) =>
      side === "a" ? g.teamAPoints > g.teamBPoints : g.teamBPoints > g.teamAPoints,
    ).length;
  }

  function save(scores: GameScore[]) {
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

  function doComplete() {
    setConfirmComplete(false);
    startTransition(async () => {
      const res = await markComplete(league.id, true);
      if (res.ok) {
        toast("League complete");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  const finalRecorded = final?.status === "recorded";
  const champion = finalRecorded ? nameOf(final?.winnerTeamId) : null;

  return (
    <div>
      <h1 className="h">Knockout</h1>
      <p className="hint">
        Single match per round. Semifinal winners drop into the Final
        automatically; the Final unlocks once both are decided.
      </p>

      {sf1 && sf2 && (
        <div className="ko-wrap" style={{ marginTop: 18 }}>
          <KoCard
            match={sf1}
            caption="Semifinal 1 · Seed 1 v 4"
            seedA="1"
            seedB="4"
            placeholderA="—"
            placeholderB="—"
            footNote="Best of 3"
            nameOf={nameOf}
            gamesWon={gamesWon}
            pending={pending}
            onEdit={setEditing}
            onClear={clear}
          />
          <KoCard
            match={sf2}
            caption="Semifinal 2 · Seed 2 v 3"
            seedA="2"
            seedB="3"
            placeholderA="—"
            placeholderB="—"
            footNote="Best of 3"
            nameOf={nameOf}
            gamesWon={gamesWon}
            pending={pending}
            onEdit={setEditing}
            onClear={clear}
          />
        </div>
      )}

      <KoCard
        match={final}
        caption="Final"
        seedA={sf1 ? "SF1" : "1"}
        seedB={sf2 ? "SF2" : "2"}
        placeholderA="Awaiting Semifinal 1"
        placeholderB="Awaiting Semifinal 2"
        footNote="Decides the champion"
        isFinal
        nameOf={nameOf}
        gamesWon={gamesWon}
        pending={pending}
        onEdit={setEditing}
        onClear={clear}
      />

      {champion && (
        <div className="champ-banner">
          <div className="eb">★ CHAMPION</div>
          <div className="nm">{champion}</div>
        </div>
      )}

      <div className="actions">
        <div className="spacer" />
        <span className="cta-note">
          Marking complete locks everything, permanently.
        </span>
        <button
          className="btn btn-primary"
          onClick={() => setConfirmComplete(true)}
          disabled={pending || !finalRecorded}
        >
          Mark complete →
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
        onSave={save}
        onCancel={() => setEditing(null)}
      />

      <ConfirmDialog
        open={confirmComplete}
        title="Mark the league complete?"
        body="This is permanent. All results lock and the league becomes a read-only public archive."
        confirmLabel="Mark complete"
        pending={pending}
        onConfirm={doComplete}
        onCancel={() => setConfirmComplete(false)}
      />
    </div>
  );
}

function KoCard({
  match,
  caption,
  seedA,
  seedB,
  placeholderA,
  placeholderB,
  footNote,
  isFinal = false,
  nameOf,
  gamesWon,
  pending,
  onEdit,
  onClear,
}: {
  match?: MatchWithGames;
  caption: string;
  seedA: string;
  seedB: string;
  placeholderA: string;
  placeholderB: string;
  footNote: string;
  isFinal?: boolean;
  nameOf: (id: string | null | undefined) => string;
  gamesWon: (m: MatchWithGames, side: "a" | "b") => number;
  pending: boolean;
  onEdit: (m: MatchWithGames) => void;
  onClear: (m: MatchWithGames) => void;
}) {
  if (!match) return null;
  const isRec = match.status === "recorded";
  const hasBoth = Boolean(match.teamAId && match.teamBId);
  const winnerIsA = match.winnerTeamId === match.teamAId;
  const winnerIsB = match.winnerTeamId === match.teamBId;

  return (
    <div className={`ko-card${isFinal ? " ko-final" : ""}`}>
      <div className="cap">{caption}</div>
      <div className={`ks${isRec && winnerIsA ? " w" : ""}`}>
        <span className="seed">{seedA}</span>
        <span className={`nm${match.teamAId ? "" : " tbd"}`}>
          {match.teamAId ? nameOf(match.teamAId) : placeholderA}
        </span>
        <span className="sc">{isRec ? gamesWon(match, "a") : ""}</span>
      </div>
      <div className={`ks${isRec && winnerIsB ? " w" : ""}`}>
        <span className="seed">{seedB}</span>
        <span className={`nm${match.teamBId ? "" : " tbd"}`}>
          {match.teamBId ? nameOf(match.teamBId) : placeholderB}
        </span>
        <span className="sc">{isRec ? gamesWon(match, "b") : ""}</span>
      </div>
      {isRec && (
        <div className="res-score" style={{ padding: "6px 2px 0" }}>
          {match.games.map((g) => `${g.teamAPoints}–${g.teamBPoints}`).join(", ")}
        </div>
      )}
      <div className="ko-foot">
        <span className="cta-note">{footNote}</span>
        <div style={{ display: "flex", gap: 8 }}>
          {isRec && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => onClear(match)}
              disabled={pending}
            >
              Clear
            </button>
          )}
          <button
            className={`btn btn-sm ${isRec ? "btn-ghost" : "btn-primary"}`}
            onClick={() => onEdit(match)}
            disabled={pending || !hasBoth}
          >
            {isRec ? "Edit result" : "Enter result"}
          </button>
        </div>
      </div>
    </div>
  );
}
