import { describe, expect, it } from "vitest";
import { isValidGame, validateMatch } from "./validation";

describe("isValidGame", () => {
  it("accepts a standard 21-x win", () => {
    expect(isValidGame({ a: 21, b: 18 })).toBe(true);
    expect(isValidGame({ a: 21, b: 0 })).toBe(true);
    expect(isValidGame({ a: 15, b: 21 })).toBe(true);
  });

  it("accepts deuce wins by exactly 2 up to 29", () => {
    expect(isValidGame({ a: 22, b: 20 })).toBe(true);
    expect(isValidGame({ a: 29, b: 27 })).toBe(true);
  });

  it("accepts the 30-29 hard cap", () => {
    expect(isValidGame({ a: 30, b: 29 })).toBe(true);
    expect(isValidGame({ a: 29, b: 30 })).toBe(true);
  });

  it("rejects 21-20 (must win by 2 once at 20-all)", () => {
    expect(isValidGame({ a: 21, b: 20 })).toBe(false);
  });

  it("rejects a tie", () => {
    expect(isValidGame({ a: 21, b: 21 })).toBe(false);
    expect(isValidGame({ a: 0, b: 0 })).toBe(false);
  });

  it("rejects deuce not won by exactly 2", () => {
    expect(isValidGame({ a: 24, b: 20 })).toBe(false);
    expect(isValidGame({ a: 30, b: 28 })).toBe(false);
  });

  it("rejects over-cap and negatives and non-integers", () => {
    expect(isValidGame({ a: 31, b: 29 })).toBe(false);
    expect(isValidGame({ a: -1, b: 21 })).toBe(false);
    expect(isValidGame({ a: 21.5, b: 10 })).toBe(false);
  });
});

describe("validateMatch", () => {
  it("accepts a legal 2-0", () => {
    const r = validateMatch([
      { a: 21, b: 15 },
      { a: 21, b: 18 },
    ]);
    expect(r).toEqual({ ok: true, winnerSide: "a" });
  });

  it("accepts a legal 2-1", () => {
    const r = validateMatch([
      { a: 21, b: 15 },
      { a: 18, b: 21 },
      { a: 21, b: 19 },
    ]);
    expect(r).toEqual({ ok: true, winnerSide: "a" });
  });

  it("accepts a legal 2-1 won by side b", () => {
    const r = validateMatch([
      { a: 15, b: 21 },
      { a: 21, b: 18 },
      { a: 19, b: 21 },
    ]);
    expect(r).toEqual({ ok: true, winnerSide: "b" });
  });

  it("accepts deuce game scores 22-20 / 30-29 within a match", () => {
    const r = validateMatch([
      { a: 22, b: 20 },
      { a: 30, b: 29 },
    ]);
    expect(r).toEqual({ ok: true, winnerSide: "a" });
  });

  it("rejects when any game is illegal (21-20)", () => {
    const r = validateMatch([
      { a: 21, b: 20 },
      { a: 21, b: 10 },
    ]);
    expect(r.ok).toBe(false);
  });

  it("rejects a 1-game match", () => {
    const r = validateMatch([{ a: 21, b: 10 }]);
    expect(r.ok).toBe(false);
  });

  it("rejects a 4-game match", () => {
    const r = validateMatch([
      { a: 21, b: 10 },
      { a: 21, b: 12 },
      { a: 21, b: 14 },
      { a: 21, b: 16 },
    ]);
    expect(r.ok).toBe(false);
  });

  it("rejects a 2-game match that is actually 1-1", () => {
    const r = validateMatch([
      { a: 21, b: 10 },
      { a: 10, b: 21 },
    ]);
    expect(r.ok).toBe(false);
  });

  it("rejects a 3-game match that is 3-0 (extra game after decided)", () => {
    const r = validateMatch([
      { a: 21, b: 10 },
      { a: 21, b: 12 },
      { a: 21, b: 14 },
    ]);
    expect(r.ok).toBe(false);
  });
});
