import type { League } from "@/lib/db/schema";

const STEPS: { key: League["state"]; label: string }[] = [
  { key: "setup", label: "Setup" },
  { key: "group", label: "Group" },
  { key: "knockout", label: "Knockout" },
  { key: "complete", label: "Complete" },
];

const ORDER: Record<string, number> = {
  setup: 0,
  group: 1,
  knockout: 2,
  complete: 3,
};

export function Stepper({ state }: { state: League["state"] }) {
  // Abandoned leagues never reach the public stepper; clamp to setup if seen.
  const currentOrder = ORDER[state] ?? 0;

  return (
    <div className="stepper">
      {STEPS.map((step, i) => {
        const order = ORDER[step.key];
        const cls =
          order < currentOrder ? "step done" : order === currentOrder ? "step current" : "step";
        return (
          <span key={step.key} className="contents">
            {i > 0 ? <span className="step-conn" /> : null}
            <div className={cls}>
              <span className="num">{i + 1}</span>
              <span className="lab">{step.label}</span>
            </div>
          </span>
        );
      })}
    </div>
  );
}
