import { describe, it, expect } from "vitest";
import { buildStreak, cleanStreak, weeklyRate, monthlyRate, goalProgress } from "../lib/stats.js";
import { resolveGoalProgress } from "../lib/goalCompute.js";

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
  it("returns null when no relapses have been logged", () => {
    expect(cleanStreak(null, today)).toBeNull();
  });

  it("is 0 when relapsed today", () => {
    expect(cleanStreak(today, today)).toBe(0);
  });

  it("counts days since last relapse", () => {
    // relapsed Jun 2 → clean Jun 3, 4, 5 = 3 days
    expect(cleanStreak("2026-06-02", today)).toBe(3);
  });

  it("counts correctly when last relapse was far back", () => {
    // relapsed May 15 → clean May 16..Jun 5 = 21 days
    expect(cleanStreak("2026-05-15", "2026-06-05")).toBe(21);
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

  it("break count goal: on_track while relapses stay <= target before deadline", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break",
      ["2026-06-02", "2026-06-04"],
      today,
    );
    expect(r.current).toBe(2);
    expect(r.status).toBe("on_track");
    expect(r.achieved).toBe(false);
  });

  it("break count goal: not achieved once relapses exceed target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 1, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break",
      ["2026-06-02", "2026-06-04"],
      today,
    );
    expect(r.achieved).toBe(false);
    expect(r.status).toBe("failed");
  });
});

describe("goalProgress – status", () => {
  it("break+count: on_track when under limit before deadline", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", ["2026-06-02"], "2026-06-05",
    );
    expect(r.status).toBe("on_track");
    expect(r.achieved).toBe(false);
  });

  it("break+count: failed when count exceeds targetValue", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 1, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", ["2026-06-02", "2026-06-04"], "2026-06-05",
    );
    expect(r.status).toBe("failed");
    expect(r.achieved).toBe(false);
  });

  it("break+count: achieved when at deadline without exceeding", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 3, periodStart: "2026-06-01", targetDate: "2026-06-05" },
      "break", ["2026-06-02"], "2026-06-05",
    );
    expect(r.status).toBe("achieved");
    expect(r.achieved).toBe(true);
  });

  it("streak: failed when days remaining < days needed", () => {
    // need 30-streak, current=5, daysAvailable("2026-06-05","2026-06-14")=10, need 25 → failed
    const logs = ["2026-06-01","2026-06-02","2026-06-03","2026-06-04","2026-06-05"];
    const r = goalProgress(
      { targetType: "streak", targetValue: 30, periodStart: null, targetDate: "2026-06-14" },
      "build", logs, "2026-06-05",
    );
    expect(r.status).toBe("failed");
  });

  it("streak: on_track when days remaining >= days needed", () => {
    const logs = ["2026-06-01","2026-06-02","2026-06-03","2026-06-04","2026-06-05"];
    const r = goalProgress(
      { targetType: "streak", targetValue: 8, periodStart: null, targetDate: "2026-06-14" },
      "build", logs, "2026-06-05",
    );
    // need 3 more, 10 days available → on_track
    expect(r.status).toBe("on_track");
  });

  it("build+count: failed when deadline passed without reaching target", () => {
    const r = goalProgress(
      { targetType: "count", targetValue: 10, periodStart: "2026-05-01", targetDate: "2026-06-04" },
      "build", ["2026-05-01","2026-05-02"], "2026-06-05",
    );
    expect(r.status).toBe("failed");
  });

  it("build+count: on_track on exact deadline day when one more log can still achieve it", () => {
    // current=4, target=5, today===targetDate → 1 day available, need 1 more → on_track
    const r = goalProgress(
      { targetType: "count", targetValue: 5, periodStart: "2026-06-01", targetDate: "2026-06-05" },
      "build",
      ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04"],
      "2026-06-05",
    );
    expect(r.status).toBe("on_track");
  });

  it("build+count: failed when impossible to log enough before deadline", () => {
    // need 10, have 2, today=Jun 5, targetDate=Jun 10 → daysAvailable=6 but need 8 more → impossible
    const r = goalProgress(
      { targetType: "count", targetValue: 10, periodStart: "2026-06-01", targetDate: "2026-06-10" },
      "build", ["2026-06-01","2026-06-02"], "2026-06-05",
    );
    expect(r.status).toBe("failed"); // need 8 more, only 6 days available
  });

  it("break+streak: on_track when days clean < target and enough days remain", () => {
    // no relapses, today = createdAt, streak = 1, target = 5, 10 days until deadline → on_track
    const r = goalProgress(
      { targetType: "streak", targetValue: 5, periodStart: "2026-06-05", targetDate: "2026-06-14" },
      "break", [], "2026-06-05",
    );
    expect(r.status).toBe("on_track");
    expect(r.achieved).toBe(false);
  });

  it("break+streak: achieved when clean streak reaches target", () => {
    // 5 consecutive clean days, target = 5 → achieved
    const logs: string[] = []; // no relapses
    const r = goalProgress(
      { targetType: "streak", targetValue: 5, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", logs, "2026-06-05",
    );
    // cleanStreak([], "2026-06-05", "2026-06-01") = 5 (Jun01–Jun05 all clean)
    expect(r.status).toBe("achieved");
    expect(r.achieved).toBe(true);
  });

  it("break+streak: neverRelapsed true when no relapses", () => {
    const r = goalProgress(
      { targetType: "streak", targetValue: 5, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", [], "2026-06-05",
    );
    expect(r.neverRelapsed).toBe(true);
  });

  it("break+streak: neverRelapsed false when relapses exist; current = days since last relapse", () => {
    // relapsed Jun 3 → clean Jun 4, 5 = 2 days
    const r = goalProgress(
      { targetType: "streak", targetValue: 10, periodStart: "2026-06-01", targetDate: "2026-06-30" },
      "break", ["2026-06-03"], "2026-06-05",
    );
    expect(r.neverRelapsed).toBe(false);
    expect(r.current).toBe(2);
  });

  it("build+streak: neverRelapsed always false", () => {
    const r = goalProgress(
      { targetType: "streak", targetValue: 5, periodStart: null, targetDate: "2026-06-30" },
      "build", ["2026-06-03", "2026-06-04", "2026-06-05"], "2026-06-05",
    );
    expect(r.neverRelapsed).toBe(false);
  });
});

describe("resolveGoalProgress", () => {
  it("break+streak: achieved goal stays achieved after targetDate when caller filters logDates to the goal window", () => {
    // Regression: the goals router used to pass MAX(loggedDate) with no date bound,
    // so a relapse logged after targetDate would flip a previously-achieved goal to
    // "failed". The fix filters the MAX query to loggedDate <= targetDate. This test
    // verifies the compute layer produces "achieved" when correctly-filtered logDates
    // (empty, because the only relapse was post-targetDate) are supplied.
    const r = resolveGoalProgress(
      { targetType: "streak", targetValue: 1, periodStart: "2026-06-07", targetDate: "2026-06-07" },
      "break",
      "2026-06-01",
      [],            // no relapses within the goal window (post-target relapse correctly filtered out)
      "2026-06-08",  // today is after targetDate — goal is finalized
    );
    expect(r.status).toBe("achieved");
    expect(r.achieved).toBe(true);
  });

  it("break+streak: finalized on_track goal (insufficient streak) becomes failed", () => {
    // target = 5 clean days, period Apr 1–5, only 2 clean days logged before a relapse
    // today = Apr 6 → finalized, didn't reach target → failed
    const r = resolveGoalProgress(
      { targetType: "streak", targetValue: 5, periodStart: "2026-04-01", targetDate: "2026-04-05" },
      "break",
      "2026-04-01",
      ["2026-04-03"],  // relapsed on Apr 3 → only 2 clean days (Apr 1-2) before relapse; at targetDate only 2 clean days
      "2026-04-06",    // today is after targetDate
    );
    expect(r.status).toBe("failed");
    expect(r.achieved).toBe(false);
  });

  it("build+streak: achieved goal stays achieved after targetDate regardless of future activity", () => {
    // Build habits log dates are filtered to <= targetDate by the router, so
    // any logs after targetDate are never passed in. This verifies the frozen
    // effectiveToday = targetDate produces the right result.
    const r = resolveGoalProgress(
      { targetType: "streak", targetValue: 3, periodStart: null, targetDate: "2026-06-05" },
      "build",
      "2026-06-01",
      ["2026-06-03", "2026-06-04", "2026-06-05"],  // 3-day streak ending on targetDate
      "2026-06-08",  // today is after targetDate — goal is finalized
    );
    expect(r.status).toBe("achieved");
    expect(r.achieved).toBe(true);
  });
});
