import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, signToken, verifyToken } from "../lib/auth.js";

describe("password hashing", () => {
  it("verifies a correct password and rejects a wrong one", async () => {
    const hash = await hashPassword("hunter2");
    expect(hash).not.toBe("hunter2");
    expect(await verifyPassword("hunter2", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});

describe("jwt", () => {
  it("round-trips a userId", () => {
    const token = signToken({ userId: 42 }, "test-secret", 7);
    expect(verifyToken(token, "test-secret")).toEqual({ userId: 42 });
  });

  it("returns null for a tampered/invalid token", () => {
    expect(verifyToken("not.a.token", "test-secret")).toBeNull();
  });

  it("returns null when verified with the wrong secret", () => {
    const token = signToken({ userId: 1 }, "secret-a", 7);
    expect(verifyToken(token, "secret-b")).toBeNull();
  });
});
