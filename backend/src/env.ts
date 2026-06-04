import { z } from "zod";

const schema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGIN: z.string().url(),
  BACKEND_PORT: z.coerce.number().int().positive().default(3000),
  SEED_ON_BOOT: z
    .string()
    .transform((v) => v.toLowerCase() === "true")
    .default("false"),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: NodeJS.ProcessEnv | Record<string, string | undefined>): Env {
  return schema.parse(source);
}

// Only export env in non-test environments to avoid errors during test import
export const env: Env | undefined =
  process.env.NODE_ENV !== "test"
    ? parseEnv(process.env)
    : undefined;
