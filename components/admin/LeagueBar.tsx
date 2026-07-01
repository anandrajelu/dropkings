"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/toast";
import { discardLeague } from "@/lib/actions/league";
import type { League } from "@/lib/db/schema";

const STATE_PILL: Record<League["state"], { cls: string; label: string }> = {
  setup: { cls: "state", label: "Setup" },
  group: { cls: "state", label: "Group" },
  knockout: { cls: "state", label: "Knockout" },
  complete: { cls: "done", label: "Complete" },
  abandoned: { cls: "gone", label: "Abandoned" },
};

export function LeagueBar({
  league,
  teamCount,
}: {
  league: League;
  teamCount: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const pill = STATE_PILL[league.state];
  const structureLabel =
    league.structure === "single" ? "Single round-robin" : "Double round-robin";
  const canDiscard = ["setup", "group", "knockout"].includes(league.state);

  function confirmDiscard() {
    startTransition(async () => {
      const res = await discardLeague(league.id, true);
      if (res.ok) {
        toast("League discarded");
        setOpen(false);
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  return (
    <div className="lbar">
      <div>
        <div className="lname">{league.name}</div>
        <div className="lmeta">
          <span>{pill.label}</span>
          <span>·</span>
          <span>{structureLabel}</span>
          <span>·</span>
          <span>
            {teamCount} {teamCount === 1 ? "team" : "teams"}
          </span>
        </div>
      </div>
      <div className="lright">
        <span className={`pill ${pill.cls}`}>
          <i />
          {pill.label}
        </span>
        {canDiscard ? (
          <button
            className="btn btn-danger btn-sm"
            onClick={() => setOpen(true)}
          >
            Discard
          </button>
        ) : null}
      </div>

      <ConfirmDialog
        open={open}
        title="Discard this league?"
        body="The league moves to Abandoned and becomes a read-only archive. This cannot be undone."
        confirmLabel="Discard league"
        danger
        pending={pending}
        onConfirm={confirmDiscard}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}
