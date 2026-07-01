"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { createLeague } from "@/lib/actions/league";

export function CreateLeague() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [structure, setStructure] = useState<"single" | "double">("single");
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const res = await createLeague({ name, structure });
      if (res.ok) {
        toast("League created");
        router.refresh();
      } else {
        toast(res.error, "err");
      }
    });
  }

  return (
    <div>
      <h1 className="h">Create a league</h1>
      <p className="hint">
        One league runs at a time. Name it, pick the group-stage format, then add
        teams.
      </p>

      <div className="card">
        <div className="card-h">League name</div>
        <input
          className="tin"
          style={{ width: "100%" }}
          placeholder="e.g. T. Nagar Monsoon Doubles"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="card">
        <div className="card-h">Group-stage format</div>
        <div className="seg">
          <button
            className={structure === "single" ? "on" : ""}
            onClick={() => setStructure("single")}
          >
            Single round-robin
          </button>
          <button
            className={structure === "double" ? "on" : ""}
            onClick={() => setStructure("double")}
          >
            Double round-robin
          </button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          Every team plays every other once (single) or twice (double). Editable
          until you start.
        </p>
      </div>

      <div className="actions">
        <div className="spacer" />
        <button
          className="btn btn-primary"
          onClick={submit}
          disabled={pending || name.trim().length === 0}
        >
          {pending ? "Creating…" : "Create league →"}
        </button>
      </div>
    </div>
  );
}
