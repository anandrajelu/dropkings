/**
 * Round-robin fixture generation (FR-FIX-001/006, TDD §5.1).
 *
 * Pairings only — no dates, venues, or home/away. The circle method produces
 * each unordered pair exactly once (single round-robin). For odd team counts a
 * temporary BYE slot is inserted and dropped, so no BYE ever leaks out.
 *
 * The caller layer assigns `order_index` and, for a double round-robin,
 * duplicates the set with `meeting_number = 2`.
 *
 * Pure: no DB / IO.
 */

const BYE = "__BYE__";

export type Pairing = [string, string];

export function generatePairings(teamIds: string[]): Pairing[] {
  const ids = [...teamIds];
  if (ids.length < 2) return [];

  if (ids.length % 2 === 1) ids.push(BYE);

  const n = ids.length;
  const rounds = n - 1;
  const half = n / 2;
  const arr = ids.slice();
  const out: Pairing[] = [];

  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < half; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a !== BYE && b !== BYE) out.push([a, b]);
    }
    // Rotate, keeping index 0 fixed (circle method).
    arr.splice(1, 0, arr.pop()!);
  }

  return out;
}
