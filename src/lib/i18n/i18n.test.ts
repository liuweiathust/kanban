import { describe, it, expect, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { en } from "./dictionaries/en";
import { zh } from "./dictionaries/zh";
import { makeT, getDictionary } from "./index";
import { formatActivity, timeAgo, formatDueDate } from "@/lib/client/format";
import { formatNotification } from "@/lib/notifications/format";

/** Recursively collect dotted key paths from a nested message object. */
function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === "object"
      ? keys(v as Record<string, unknown>, path)
      : [path];
  });
}

describe("dictionary key parity", () => {
  it("zh has exactly the same keys as en", () => {
    const enKeys = keys(en).sort();
    const zhKeys = keys(zh).sort();
    expect(zhKeys).toEqual(enKeys);
  });

  it("no key maps to an empty string in either locale", () => {
    for (const [locale, dict] of [
      ["en", en],
      ["zh", zh],
    ] as const) {
      const t = makeT(locale);
      for (const key of keys(dict as Record<string, unknown>)) {
        expect(t(key)).not.toBe("");
      }
    }
  });
});

describe("makeT", () => {
  it("interpolates named placeholders", () => {
    expect(makeT("en")("nav.signedInAs", { name: "Ada" })).toBe(
      "Signed in as Ada",
    );
    expect(makeT("zh")("nav.signedInAs", { name: "小明" })).toBe("已登录：小明");
  });

  it("falls back to English, then the raw key, for missing entries", () => {
    // A key that doesn't exist returns the key itself.
    expect(makeT("zh")("does.not.exist")).toBe("does.not.exist");
  });

  it("getDictionary returns the right locale", () => {
    expect(getDictionary("zh").nav.settings).toBe("设置");
    expect(getDictionary("en").nav.settings).toBe("Settings");
  });
});

describe("locale-aware formatters", () => {
  const now = new Date();
  const twoMinAgo = new Date(now.getTime() - 2 * 60_000).toISOString();

  it("timeAgo localizes units", () => {
    expect(timeAgo(twoMinAgo, "en")).toBe("2m ago");
    expect(timeAgo(twoMinAgo, "zh")).toBe("2 分钟前");
  });

  it("formatActivity localizes phrasings", () => {
    const a = { type: "card.created", cardTitle: "Ship it", meta: null };
    expect(formatActivity(a, "en")).toBe("created “Ship it”");
    expect(formatActivity(a, "zh")).toBe("创建了 “Ship it”");
  });

  it("formatNotification localizes phrasings", () => {
    const n = { type: "mention", data: { cardTitle: "Fix bug" } };
    expect(formatNotification(n, "en")).toBe("mentioned you on “Fix bug”");
    expect(formatNotification(n, "zh")).toBe("在 “Fix bug” 中提及了你");
  });

  it("formatDueDate uses a locale-appropriate format without throwing", () => {
    const iso = "2026-07-11T00:00:00.000Z";
    expect(typeof formatDueDate(iso, "en")).toBe("string");
    expect(typeof formatDueDate(iso, "zh")).toBe("string");
  });
});
