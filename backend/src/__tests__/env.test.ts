import { describe, it, expect } from "vitest";
import { parseEnv } from "../env.js";

describe("parseEnv", () => {
  const base = {
    DB_HOST: "db",
    DB_PORT: "3306",
    DB_NAME: "habitshaper",
    DB_USER: "habitshaper",
    DB_PASSWORD: "pw",
    JWT_SECRET: "secret",
    SESSION_TTL_DAYS: "7",
    CORS_ORIGIN: "http://localhost:5173",
    BACKEND_PORT: "3000",
    SEED_ON_BOOT: "true",
  };

  it("parses a valid environment with correct types", () => {
    const env = parseEnv(base);
    expect(env.DB_PORT).toBe(3306);
    expect(env.SESSION_TTL_DAYS).toBe(7);
    expect(env.SEED_ON_BOOT).toBe(true);
    expect(env.CORS_ORIGIN).toBe("http://localhost:5173");
  });

  it("throws when a required variable is missing", () => {
    const { JWT_SECRET, ...missing } = base;
    expect(() => parseEnv(missing)).toThrow();
  });

  it("treats SEED_ON_BOOT=false as false", () => {
    expect(parseEnv({ ...base, SEED_ON_BOOT: "false" }).SEED_ON_BOOT).toBe(false);
  });
});
