import { describe, it, expect } from "vitest";
import {
  cardMatchesFilters,
  filtersActive,
  formatActivity,
  timeAgo,
  EMPTY_FILTERS,
  type CardFilters,
} from "./format";
import type { CardView } from "@/lib/types";

function makeCard(overrides: Partial<CardView> = {}): CardView {
  return {
    id: "c1",
    columnId: "col1",
    title: "Fix the login bug",
    description: "Users can't sign in on Safari",
    position: 0,
    dueDate: null,
    assigneeId: null,
    labelIds: [],
    commentCount: 0,
    checklist: [],
    ...overrides,
  };
}

const filters = (o: Partial<CardFilters> = {}): CardFilters => ({
  ...EMPTY_FILTERS,
  ...o,
});

describe("cardMatchesFilters", () => {
  it("matches everything with empty filters", () => {
    expect(cardMatchesFilters(makeCard(), EMPTY_FILTERS)).toBe(true);
  });

  it("matches text in title or description (case-insensitive)", () => {
    const card = makeCard();
    expect(cardMatchesFilters(card, filters({ text: "LOGIN" }))).toBe(true);
    expect(cardMatchesFilters(card, filters({ text: "safari" }))).toBe(true);
    expect(cardMatchesFilters(card, filters({ text: "nonexistent" }))).toBe(false);
  });

  it("filters by assignee, including unassigned", () => {
    expect(
      cardMatchesFilters(makeCard({ assigneeId: "u1" }), filters({ assigneeId: "u1" })),
    ).toBe(true);
    expect(
      cardMatchesFilters(makeCard({ assigneeId: "u2" }), filters({ assigneeId: "u1" })),
    ).toBe(false);
    expect(
      cardMatchesFilters(makeCard({ assigneeId: null }), filters({ assigneeId: "none" })),
    ).toBe(true);
    expect(
      cardMatchesFilters(makeCard({ assigneeId: "u1" }), filters({ assigneeId: "none" })),
    ).toBe(false);
  });

  it("filters by labels with AND semantics", () => {
    const card = makeCard({ labelIds: ["a", "b"] });
    expect(cardMatchesFilters(card, filters({ labelIds: ["a"] }))).toBe(true);
    expect(cardMatchesFilters(card, filters({ labelIds: ["a", "b"] }))).toBe(true);
    expect(cardMatchesFilters(card, filters({ labelIds: ["a", "c"] }))).toBe(false);
  });

  it("filters by due status", () => {
    const past = new Date(Date.now() - 86400000).toISOString();
    const noDate = makeCard({ dueDate: null });
    const overdue = makeCard({ dueDate: past });
    expect(cardMatchesFilters(overdue, filters({ due: "overdue" }))).toBe(true);
    expect(cardMatchesFilters(noDate, filters({ due: "overdue" }))).toBe(false);
    expect(cardMatchesFilters(noDate, filters({ due: "none" }))).toBe(true);
    expect(cardMatchesFilters(overdue, filters({ due: "none" }))).toBe(false);
  });

  it("combines filters with AND", () => {
    const card = makeCard({ assigneeId: "u1", labelIds: ["a"] });
    expect(
      cardMatchesFilters(card, filters({ assigneeId: "u1", labelIds: ["a"], text: "login" })),
    ).toBe(true);
    expect(
      cardMatchesFilters(card, filters({ assigneeId: "u1", labelIds: ["b"] })),
    ).toBe(false);
  });
});

describe("filtersActive", () => {
  it("is false for empty filters and true when any is set", () => {
    expect(filtersActive(EMPTY_FILTERS)).toBe(false);
    expect(filtersActive(filters({ text: "x" }))).toBe(true);
    expect(filtersActive(filters({ assigneeId: "none" }))).toBe(true);
    expect(filtersActive(filters({ labelIds: ["a"] }))).toBe(true);
    expect(filtersActive(filters({ due: "overdue" }))).toBe(true);
  });
});

describe("timeAgo", () => {
  it("returns just now for recent times", () => {
    expect(timeAgo(new Date().toISOString())).toBe("just now");
  });
  it("returns minutes / hours / days", () => {
    expect(timeAgo(new Date(Date.now() - 5 * 60000).toISOString())).toBe("5m ago");
    expect(timeAgo(new Date(Date.now() - 3 * 3600000).toISOString())).toBe("3h ago");
    expect(timeAgo(new Date(Date.now() - 2 * 86400000).toISOString())).toBe("2d ago");
  });
});

describe("formatActivity", () => {
  it("formats card events", () => {
    expect(formatActivity({ type: "card.created", cardTitle: "Bug" })).toBe(
      "created “Bug”",
    );
    expect(
      formatActivity({ type: "card.moved", cardTitle: "Bug", meta: { from: "To Do", to: "Done" } }),
    ).toBe("moved “Bug” from To Do to Done");
    expect(
      formatActivity({ type: "card.updated", cardTitle: "Bug", meta: { fields: ["assignee"] } }),
    ).toBe("updated assignee on “Bug”");
    expect(formatActivity({ type: "card.deleted", meta: { title: "Old" } })).toBe(
      "deleted “Old”",
    );
  });

  it("formats column, member, and comment events", () => {
    expect(formatActivity({ type: "column.created", meta: { name: "QA" } })).toBe(
      "added column “QA”",
    );
    expect(formatActivity({ type: "member.added", meta: { memberName: "Bob" } })).toBe(
      "added Bob",
    );
    expect(formatActivity({ type: "comment.added", cardTitle: "Bug" })).toBe(
      "commented on “Bug”",
    );
  });

  it("falls back to the raw type for unknown events", () => {
    expect(formatActivity({ type: "mystery.event" })).toBe("mystery.event");
  });
});
