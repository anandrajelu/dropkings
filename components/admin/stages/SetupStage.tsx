"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { LeagueDetail } from "@/lib/db/queries";
import type { Team } from "@/lib/db/schema";
import { setStructure, startLeague } from "@/lib/actions/league";
import { addTeam, editTeam, removeTeam } from "@/lib/actions/teams";

const TEAM_MIN = 3;
const TEAM_MAX = 6;

export function SetupStage({ detail }: { detail: LeagueDetail }) {
  const router = useRouter();
  const toast = useToast();
  const { league, teams } = detail;

  const [pending, startTransition] = useTransition();
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmStart, setConfirmStart] = useState(false);

  const count = teams.length;
  const canStart = count >= TEAM_MIN && count <= TEAM_MAX;
  const atCap = count >= TEAM_MAX;

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast(msg);
        router.refresh();
      } else {
        toast(res.error ?? "Something went wrong", "err");
      }
    });
  }

  function pickStructure(structure: "single" | "double") {
    if (structure === league.structure) return;
    run(() => setStructure(league.id, structure), "Format updated");
  }

  function add() {
    const a = p1.trim();
    const b = p2.trim();
    if (!a || !b) {
      toast("Both player names are required.", "err");
      return;
    }
    startTransition(async () => {
      const res = await addTeam(league.id, a, b);
      if (res.ok) {
        setP1("");
        setP2("");
        toast("Team added");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  function doStart() {
    setConfirmStart(false);
    run(() => startLeague(league.id), "League started");
  }

  return (
    <div>
      <h1 className="h">Set up the league</h1>
      <p className="hint">
        Pick the group-stage format and add teams. A team is two player names;
        it&rsquo;s auto-named from them. You need 3 to 6 teams to start.
      </p>

      <div className="card">
        <div className="card-h">Group-stage format</div>
        <div className="seg">
          <button
            className={league.structure === "single" ? "on" : ""}
            onClick={() => pickStructure("single")}
            disabled={pending}
          >
            Single round-robin
          </button>
          <button
            className={league.structure === "double" ? "on" : ""}
            onClick={() => pickStructure("double")}
            disabled={pending}
          >
            Double round-robin
          </button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          Every team plays every other once (single) or twice (double). Editable
          until you start.
        </p>
      </div>

      <div className="card">
        <div className="card-h">Teams</div>
        <div className="team-add">
          <input
            className="tin"
            placeholder="Player 1"
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            disabled={pending || atCap}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <input
            className="tin"
            placeholder="Player 2"
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            disabled={pending || atCap}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <button
            className="btn btn-ghost"
            onClick={add}
            disabled={pending || atCap}
          >
            Add team
          </button>
        </div>

        {atCap && (
          <p className="hint" style={{ marginTop: 10 }}>
            Maximum of {TEAM_MAX} teams reached.
          </p>
        )}

        <div style={{ marginTop: 6 }}>
          {teams.length === 0 && (
            <p className="hint">No teams yet — add your first pairing above.</p>
          )}
          {teams.map((team, i) =>
            editingId === team.id ? (
              <TeamEditRow
                key={team.id}
                index={i + 1}
                team={team}
                pending={pending}
                onCancel={() => setEditingId(null)}
                onSave={(a, b) => {
                  startTransition(async () => {
                    const res = await editTeam(team.id, a, b);
                    if (res.ok) {
                      setEditingId(null);
                      toast("Team updated");
                      router.refresh();
                    } else {
                      toast(res.error, "err");
                    }
                  });
                }}
              />
            ) : (
              <div className="team-row" key={team.id}>
                <span className="n">{i + 1}</span>
                <span className="nm">{team.displayName}</span>
                <button
                  className="btn btn-ghost"
                  style={{ padding: "6px 10px" }}
                  onClick={() => setEditingId(team.id)}
                  disabled={pending}
                >
                  Edit
                </button>
                <button
                  className="x"
                  aria-label={`Remove ${team.displayName}`}
                  onClick={() =>
                    run(() => removeTeam(team.id), "Team removed")
                  }
                  disabled={pending}
                >
                  ✕
                </button>
              </div>
            ),
          )}
        </div>

        <div className="count-line">
          <b>{count}</b> teams · need {TEAM_MIN}–{TEAM_MAX}
        </div>
      </div>

      <div className="actions">
        <div className="spacer" />
        <span className="cta-note">
          Starting locks the roster and generates fixtures.
        </span>
        <button
          className="btn btn-primary"
          onClick={() => setConfirmStart(true)}
          disabled={pending || !canStart}
        >
          Start league →
        </button>
      </div>

      <ConfirmDialog
        open={confirmStart}
        title="Start the league?"
        body={`This locks the roster of ${count} teams and generates the ${
          league.structure === "double" ? "double" : "single"
        } round-robin fixtures. Teams can't be changed after starting.`}
        confirmLabel="Start league"
        pending={pending}
        onConfirm={doStart}
        onCancel={() => setConfirmStart(false)}
      />
    </div>
  );
}

function TeamEditRow({
  index,
  team,
  pending,
  onSave,
  onCancel,
}: {
  index: number;
  team: Team;
  pending: boolean;
  onSave: (p1: string, p2: string) => void;
  onCancel: () => void;
}) {
  const [a, setA] = useState(team.player1Name);
  const [b, setB] = useState(team.player2Name);

  return (
    <div className="team-row">
      <span className="n">{index}</span>
      <div className="team-add" style={{ flex: 1, marginBottom: 0 }}>
        <input
          className="tin"
          value={a}
          onChange={(e) => setA(e.target.value)}
          placeholder="Player 1"
          disabled={pending}
        />
        <input
          className="tin"
          value={b}
          onChange={(e) => setB(e.target.value)}
          placeholder="Player 2"
          disabled={pending}
        />
        <button
          className="btn btn-primary"
          style={{ padding: "6px 12px" }}
          onClick={() => onSave(a.trim(), b.trim())}
          disabled={pending || !a.trim() || !b.trim()}
        >
          Save
        </button>
        <button
          className="btn btn-ghost"
          style={{ padding: "6px 12px" }}
          onClick={onCancel}
          disabled={pending}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
