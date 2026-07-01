"use client";

import { useState } from "react";
import type { ReactNode } from "react";

export function LeagueTabs({
  tabs,
  panels,
  initial = 0,
}: {
  tabs: { id: string; label: string }[];
  panels: ReactNode[];
  initial?: number;
}) {
  const [active, setActive] = useState(initial);

  return (
    <>
      <div className="tabs">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            className={`tab${i === active ? " on" : ""}`}
            onClick={() => setActive(i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="panel on">{panels[active]}</div>
    </>
  );
}
