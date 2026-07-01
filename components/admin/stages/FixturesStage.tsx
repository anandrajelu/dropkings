"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { LeagueDetail } from "@/lib/db/queries";
import { lockFixtures, reorderFixtures } from "@/lib/actions/fixtures";

type Row = { id: string; teamA: string; teamB: string; meeting: number };

export function FixturesStage({ detail }: { detail: LeagueDetail }) {
  const router = useRouter();
  const toast = useToast();
  const { league } = detail;

  const teamName = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of detail.teams) m.set(t.id, t.displayName);
    return m;
  }, [detail.teams]);

  const initial = useMemo<Row[]>(
    () =>
      detail.groupMatches.map((mt) => ({
        id: mt.id,
        teamA: teamName.get(mt.teamAId ?? "") ?? "—",
        teamB: teamName.get(mt.teamBId ?? "") ?? "—",
        meeting: mt.meetingNumber ?? 1,
      })),
    [detail.groupMatches, teamName],
  );

  const [rows, setRows] = useState<Row[]>(initial);
  const [pending, startTransition] = useTransition();
  const [confirmLock, setConfirmLock] = useState(false);

  function move(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= rows.length) return;

    const next = rows.slice();
    [next[index], next[target]] = [next[target], next[index]];
    const prev = rows;
    setRows(next);

    startTransition(async () => {
      const res = await reorderFixtures(
        league.id,
        next.map((r) => r.id),
      );
      if (!res.ok) {
        setRows(prev);
        toast(res.error, "err");
      }
    });
  }

  function doLock() {
    setConfirmLock(false);
    startTransition(async () => {
      const res = await lockFixtures(league.id);
      if (res.ok) {
        toast("Fixtures locked");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  return (
    <div>
      <h1 className="h">Order the fixtures</h1>
      <p className="hint">
        The matchups are fixed by the round-robin — you&rsquo;re only setting the
        order they&rsquo;ll be played and shown. Result entry unlocks once you
        lock the order.
      </p>

      <div className="card">
        <div className="card-h">Fixture order — {rows.length} matches</div>
        <div>
          {rows.map((r, i) => (
            <div className="fx-edit" key={r.id}>
              <span className="fx-n">{String(i + 1).padStart(2, "0")}</span>
              <div className="pair">
                <b>{r.teamA}</b> vs <b>{r.teamB}</b>
                {r.meeting === 2 && (
                  <span className="hint" style={{ marginLeft: 8 }}>
                    · 2nd meeting
                  </span>
                )}
              </div>
              <div className="reord">
                <button
                  data-up
                  aria-label="Move up"
                  onClick={() => move(i, -1)}
                  disabled={pending || i === 0}
                >
                  ↑
                </button>
                <button
                  data-down
                  aria-label="Move down"
                  onClick={() => move(i, 1)}
                  disabled={pending || i === rows.length - 1}
                >
                  ↓
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="actions">
        <div className="spacer" />
        <span className="cta-note">
          Locking is permanent — the order can&rsquo;t change after.
        </span>
        <button
          className="btn btn-primary"
          onClick={() => setConfirmLock(true)}
          disabled={pending || rows.length === 0}
        >
          Lock fixtures →
        </button>
      </div>

      <ConfirmDialog
        open={confirmLock}
        title="Lock fixture order?"
        body="After locking, the order is fixed and you can start entering results. This can't be undone."
        confirmLabel="Lock fixtures"
        pending={pending}
        onConfirm={doLock}
        onCancel={() => setConfirmLock(false)}
      />
    </div>
  );
}
