import { describe, it, expect } from "vitest";
import { resolvePrefs, prefKey, DEFAULT_PREFS } from "./prefs";
import { formatNotification, notificationHasActor } from "./format";

describe("prefKey", () => {
  it("maps due_soon/overdue to 'due' and passes others through", () => {
    expect(prefKey("due_soon")).toBe("due");
    expect(prefKey("overdue")).toBe("due");
    expect(prefKey("assigned")).toBe("assigned");
    expect(prefKey("mention")).toBe("mention");
  });
});

describe("resolvePrefs", () => {
  it("returns defaults for null/garbage", () => {
    expect(resolvePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(resolvePrefs("nope")).toEqual(DEFAULT_PREFS);
    expect(resolvePrefs(42)).toEqual(DEFAULT_PREFS);
  });

  it("merges a partial override over defaults", () => {
    const merged = resolvePrefs({ comment: { inApp: false, email: true } });
    expect(merged.comment).toEqual({ inApp: false, email: true });
    // untouched keys keep defaults
    expect(merged.assigned).toEqual(DEFAULT_PREFS.assigned);
    expect(merged.mention).toEqual(DEFAULT_PREFS.mention);
  });

  it("fills missing channel fields from defaults", () => {
    const merged = resolvePrefs({ assigned: { email: false } });
    expect(merged.assigned).toEqual({
      inApp: DEFAULT_PREFS.assigned.inApp,
      email: false,
    });
  });

  it("does not mutate DEFAULT_PREFS", () => {
    const merged = resolvePrefs({ due: { inApp: false, email: true } });
    merged.due.inApp = false;
    expect(DEFAULT_PREFS.due.inApp).toBe(true);
  });
});

describe("formatNotification", () => {
  const d = { cardTitle: "Fix bug" };
  it("formats each type", () => {
    expect(formatNotification({ type: "assigned", data: d })).toBe(
      "assigned you to “Fix bug”",
    );
    expect(formatNotification({ type: "comment", data: d })).toBe(
      "commented on “Fix bug”",
    );
    expect(formatNotification({ type: "mention", data: d })).toBe(
      "mentioned you on “Fix bug”",
    );
    expect(formatNotification({ type: "overdue", data: d })).toBe(
      "“Fix bug” is overdue",
    );
    expect(formatNotification({ type: "due_soon", data: null })).toBe(
      "a card is due soon",
    );
  });

  it("knows which types have an actor", () => {
    expect(notificationHasActor("assigned")).toBe(true);
    expect(notificationHasActor("overdue")).toBe(false);
    expect(notificationHasActor("due_soon")).toBe(false);
  });
});
