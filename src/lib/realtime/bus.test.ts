import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

import { subscribe, emit, boardChannel, userChannel } from "./bus";

beforeEach(() => {
  // Reset the globalThis-held bus between tests.
  (globalThis as unknown as { __kanbanBus?: unknown }).__kanbanBus = undefined;
});

describe("realtime bus", () => {
  it("delivers an emit to a subscriber on the same channel", () => {
    const fn = vi.fn();
    subscribe("board:A", fn);
    emit("board:A", { kind: "board" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ kind: "board" });
  });

  it("isolates channels — board:A does not reach a board:B subscriber", () => {
    const a = vi.fn();
    const b = vi.fn();
    subscribe("board:A", a);
    subscribe("board:B", b);
    emit("board:A", 1);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("delivers to every subscriber on one channel", () => {
    const a = vi.fn();
    const b = vi.fn();
    subscribe("user:1", a);
    subscribe("user:1", b);
    emit("user:1", "hi");
    expect(a).toHaveBeenCalledWith("hi");
    expect(b).toHaveBeenCalledWith("hi");
  });

  it("unsubscribe stops further delivery", () => {
    const fn = vi.fn();
    const off = subscribe("board:A", fn);
    emit("board:A", 1);
    off();
    emit("board:A", 2);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("a throwing subscriber does not break the emit for others", () => {
    const bad = vi.fn(() => {
      throw new Error("boom");
    });
    const good = vi.fn();
    subscribe("board:A", bad);
    subscribe("board:A", good);
    expect(() => emit("board:A", 1)).not.toThrow();
    expect(good).toHaveBeenCalledTimes(1);
  });

  it("emitting to a channel with no subscribers is a no-op", () => {
    expect(() => emit("board:none", 1)).not.toThrow();
  });

  it("channel key helpers", () => {
    expect(boardChannel("abc")).toBe("board:abc");
    expect(userChannel("xyz")).toBe("user:xyz");
  });
});
