import { describe, it, expect } from "vitest";
import { positionBetween, positionForIndex, needsRebalance } from "./ordering";

describe("positionBetween", () => {
  it("returns 0 for an empty list", () => {
    expect(positionBetween(undefined, undefined)).toBe(0);
  });

  it("inserts before the head", () => {
    expect(positionBetween(undefined, 5)).toBe(4);
  });

  it("appends after the tail", () => {
    expect(positionBetween(5, undefined)).toBe(6);
  });

  it("takes the midpoint between two neighbors", () => {
    expect(positionBetween(2, 4)).toBe(3);
    expect(positionBetween(0, 1)).toBe(0.5);
  });

  it("keeps the value strictly between neighbors", () => {
    const p = positionBetween(1, 2);
    expect(p).toBeGreaterThan(1);
    expect(p).toBeLessThan(2);
  });
});

describe("positionForIndex", () => {
  const positions = [0, 1, 2, 3];

  it("places at the head", () => {
    expect(positionForIndex(positions, 0)).toBe(-1);
  });

  it("places at the tail", () => {
    expect(positionForIndex(positions, positions.length)).toBe(4);
  });

  it("places in the middle (between index-1 and index)", () => {
    // index 2 -> between positions[1]=1 and positions[2]=2
    expect(positionForIndex(positions, 2)).toBe(1.5);
  });

  it("clamps out-of-range indices", () => {
    expect(positionForIndex(positions, -5)).toBe(-1); // head
    expect(positionForIndex(positions, 99)).toBe(4); // tail
  });

  it("handles an empty list", () => {
    expect(positionForIndex([], 0)).toBe(0);
  });

  it("produces an order-preserving sequence when appending repeatedly", () => {
    const seq: number[] = [];
    for (let i = 0; i < 5; i++) {
      seq.push(positionForIndex(seq, seq.length));
    }
    const sorted = [...seq].sort((a, b) => a - b);
    expect(seq).toEqual(sorted);
  });
});

describe("needsRebalance", () => {
  it("is false for well-separated positions", () => {
    expect(needsRebalance(1, 2)).toBe(false);
  });

  it("is true when positions collapse together", () => {
    expect(needsRebalance(1, 1 + 1e-9)).toBe(true);
  });
});
