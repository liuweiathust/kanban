import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { rateLimit, clearRateLimit } from "./rate-limit";
import { isExpired, expiresIn } from "./tokens";
import { baseUrl } from "./email";

describe("rateLimit", () => {
  beforeEach(() => clearRateLimit());

  it("allows up to the limit then blocks within the window", () => {
    const key = "k1";
    expect(rateLimit(key, 3, 1000, 0).ok).toBe(true);
    expect(rateLimit(key, 3, 1000, 1).ok).toBe(true);
    expect(rateLimit(key, 3, 1000, 2).ok).toBe(true);
    const blocked = rateLimit(key, 3, 1000, 3);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("allows again after the window elapses", () => {
    const key = "k2";
    rateLimit(key, 2, 1000, 0);
    rateLimit(key, 2, 1000, 10);
    expect(rateLimit(key, 2, 1000, 20).ok).toBe(false);
    // Far enough in the future that earlier hits fall out of the window.
    expect(rateLimit(key, 2, 1000, 2000).ok).toBe(true);
  });

  it("clears a single key", () => {
    const key = "k3";
    rateLimit(key, 1, 1000, 0);
    expect(rateLimit(key, 1, 1000, 1).ok).toBe(false);
    clearRateLimit(key);
    expect(rateLimit(key, 1, 1000, 2).ok).toBe(true);
  });
});

describe("token expiry", () => {
  it("treats past dates as expired and future dates as valid", () => {
    expect(isExpired(new Date(Date.now() - 1000))).toBe(true);
    expect(isExpired(expiresIn(60_000))).toBe(false);
  });
});

describe("baseUrl", () => {
  const original = process.env.APP_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = original;
  });

  it("defaults to localhost", () => {
    delete process.env.APP_URL;
    expect(baseUrl()).toBe("http://localhost:3000");
  });

  it("uses APP_URL and strips a trailing slash", () => {
    process.env.APP_URL = "https://kanban.example.com/";
    expect(baseUrl()).toBe("https://kanban.example.com");
  });
});
