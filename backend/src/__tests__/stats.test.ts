import { describe, it, expect } from "vitest";
import { buildStreak, cleanStreak, weeklyRate, monthlyRate, goalProgress } from "../lib/stats.js";

const today = "2026-06-05";

describe("buildStreak", () => {
  it("counts consecutive days ending today", () => {
    const logs = ["2026-06-03", "2026-06-04", "2026-06-05"];
    expect(buildStreak(logs, today)).toBe(3);
  });

  it("is 0 when today is not logged", () => {
    const logs = ["2026-06-03", "2026-06-04"];
    expect(buildStreak(logs, today)).toBe(0);
  });

  it("stops at the first gap", () => {
    const logs = ["2026-06-01", "2026-06-04", "2026-06-05"];
    expect(buildStreak(logs, today)).toBe(2);
  });

  it("handles an empty log list", () => {
    expect(buildStreak([], today)).toBe(0);
  });
});

describe("cleanStreak", () => {
  const createdAt = "2026-06-01";

  it("counts consecutive days with NO relapse ending today", () => {
    const relapses = ["2026-06-02"];
    // clean on 03,04,05 => 3
    expect(cleanStreak(relapses, today, createdAt)).toBe(3);
  });

  it("is 0 when today is a relapse", () => {
    expect(cleanStreak(["2026-06-05"], today, createdAt)).toBe(0);
  });

  it("is bounded by the creation date", () => {
    // no relapses ever; clean since creation 06-01..06-05 inclusive = 5
    expect(cleanStreak([], today, createdAt)).toBe(5);
  });
});

describe("weeklyRate", () => {
  it("counts logs in the current ISO week (Mon-Sun) and reports missed", () => {
    // 2026-06-05 is a Friday; ISO week = Mon 2026-06-01 .. Sun 2026-06-07
    const logs = ["2026-06-01", "2026-06-03", "2026-06-05"];
    const r = weeklyRate(logs, today);
    expect(r.completed).toBe(3);
    expect(r.total).toBe(7);
    expect(r.missed).toBe(2);
  });

  it("ignores logs outside the current week", () => {
    const logs = ["2026-05-25", "2026-06-05"];
    expect(weeklyRate(logs, today).completed).toBe(1);
  });

  it("does not count future days as missed (Friday = 5 days elapsed in week)", () => {
    // 2026-06-05 is Friday; week Mon 06-01..Sun 06-07; 5 days elapsed (Mon–Fri)
    const r = weeklyRate([], "2026-06-05");
    expect(r.missed).toBe(5);
    expect(r.total).toBe(7);
  });
});

describe("monthlyRate", () => {
  it("counts logs in the current calendar month with correct day total", () => {
    // June has 30 days
    const logs = ["2026-06-01", "2026-06-15", "2026-06-30", "2026-05-31"];
    const r = monthlyRate(logs, today);
    expect(r.completed).toBe(3);
    expect(r.total).toBe(30);
    expect(r.missed).toBe(2);
  });

  it("does not count future days as missed (June 5 = 5 days elapsed)", () => {
    const r = monthlyRate([], "2026-06-05");
    expect(r.missed).toBe(5);
    expect(r.total).toBe(30);
  });
});

describe("goalProgress", () => {
  it("streak goal: current streak over target", () => {
    const r = goalProgress(
      { targetType: "streak", targetValue: 10, periodStart: null, targetDate: "2026-12-31" },
      "build",
      ["2026-06-03", "2026-06-04", "2026-06-05"],
      today,
    );
    expect(r.current).toBe(3);
    expect(r.target).toBe(10);
    expect(r.achieved).toBe(false);
  });

  it("build count goal: counts logs within [periodStart, targetDate]", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 2, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "build",
      ["2026-06-02", "2026-06-04", "2026-05-30"],
      today,
    );
    expect(r.current).toBe(2);
    expect(r.achieved).toBe(true); // build: >= target
  });

  it("break count goal: achieved while relapses stay <= target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break",
      ["2026-06-02", "2026-06-04"],
      today,
    );
    expect(r.current).toBe(2);
    expect(r.achieved).toBe(true); // break: <= target
  });

  it("break count goal: not achieved once relapses exceed target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 1, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break",
      ["2026-06-02", "2026-06-04"],
      today,
    );
    expect(r.achieved).toBe(false);
  });
});
