/**
 * BWF best-of-3 score validation (FR-RESULT-002/003, TDD §6).
 *
 * The single validator used for BOTH group and knockout matches. Invalid
 * submissions are rejected, never coerced or partially saved.
 *
 * Pure: no DB / IO.
 */

export type GameScore = { a: number; b: number };

export type WinnerSide = "a" | "b";

export type MatchValidation =
  | { ok: true; winnerSide: WinnerSide }
  | { ok: false; reason: string };

/**
 * A single game is legal when exactly one side wins by the BWF rules:
 *  - standard win: 21 with the loser on <= 19, or
 *  - deuce (win by 2) from 22 up to 29, or
 *  - the hard cap at 30-29.
 */
export function isValidGame({ a, b }: GameScore): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b)) return false;
  if (a < 0 || b < 0) return false;
  if (a === b) return false; // no game ties

  const [hi, lo] = a > b ? [a, b] : [b, a];

  if (hi === 21 && lo <= 19) return true; // standard win
  if (hi >= 22 && hi <= 29 && hi - lo === 2) return true; // deuce, win by 2
  if (hi === 30 && lo === 29) return true; // hard cap
  return false;
}

/**
 * A match is valid only if every game is legal AND the games form a clean
 * best-of-3: exactly 2-0 (two games) or 2-1 (three games). No draws, no extra
 * games, no decided-then-kept-playing.
 */
export function validateMatch(games: GameScore[]): MatchValidation {
  if (!Array.isArray(games) || games.length < 2 || games.length > 3) {
    return { ok: false, reason: "A match must have 2 or 3 games." };
  }
  if (!games.every(isValidGame)) {
    return { ok: false, reason: "Every game must be a legal BWF score." };
  }

  let aWins = 0;
  let bWins = 0;
  for (const g of games) {
    if (g.a > g.b) aWins++;
    else bWins++;
  }

  if (games.length === 2) {
    if (!((aWins === 2 && bWins === 0) || (bWins === 2 && aWins === 0))) {
      return { ok: false, reason: "A 2-game match must be won 2-0." };
    }
  } else {
    // games.length === 3
    if (!((aWins === 2 && bWins === 1) || (bWins === 2 && aWins === 1))) {
      return { ok: false, reason: "A 3-game match must be won 2-1." };
    }
  }

  return { ok: true, winnerSide: aWins > bWins ? "a" : "b" };
}
