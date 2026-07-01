import { describe, expect, it } from "vitest";
import { generatePairings, type Pairing } from "./fixtures";

function teamIds(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `t${i + 1}`);
}

function pairKey([a, b]: Pairing): string {
  return [a, b].sort().join("|");
}

describe("generatePairings (single round-robin)", () => {
  for (let n = 3; n <= 6; n++) {
    it(`produces N×(N−1)/2 unique pairings for N=${n}`, () => {
      const ids = teamIds(n);
      const pairings = generatePairings(ids);

      // correct count
      expect(pairings.length).toBe((n * (n - 1)) / 2);

      // no self-pairings
      for (const [a, b] of pairings) expect(a).not.toBe(b);

      // no BYE leaks
      for (const [a, b] of pairings) {
        expect(a.includes("BYE")).toBe(false);
        expect(b.includes("BYE")).toBe(false);
        expect(ids).toContain(a);
        expect(ids).toContain(b);
      }

      // every unordered pair appears exactly once
      const keys = pairings.map(pairKey);
      const unique = new Set(keys);
      expect(unique.size).toBe(keys.length);

      const expectedPairs = new Set<string>();
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          expectedPairs.add([ids[i], ids[j]].sort().join("|"));
        }
      }
      expect(unique).toEqual(expectedPairs);
    });
  }
});

describe("double round-robin (caller duplicates the set)", () => {
  for (let n = 3; n <= 6; n++) {
    it(`doubling yields N×(N−1) with every pair exactly twice for N=${n}`, () => {
      const ids = teamIds(n);
      const single = generatePairings(ids);
      const double = [
        ...single.map((p) => ({ p, meeting: 1 })),
        ...single.map((p) => ({ p, meeting: 2 })),
      ];

      expect(double.length).toBe(n * (n - 1));

      const counts = new Map<string, number>();
      for (const { p } of double) {
        const k = pairKey(p);
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      for (const c of counts.values()) expect(c).toBe(2);
    });
  }
});

describe("edge cases", () => {
  it("returns no pairings for fewer than 2 teams", () => {
    expect(generatePairings([])).toEqual([]);
    expect(generatePairings(["solo"])).toEqual([]);
  });

  it("returns a single pairing for 2 teams", () => {
    expect(generatePairings(["a", "b"]).length).toBe(1);
  });
});
