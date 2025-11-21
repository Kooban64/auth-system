import fs from "node:fs";
import path from "node:path";

const REQUIRED_KEYS = [
  "PUBLIC_DOMAIN",
  "KEYCLOAK_HOSTNAME",
  "APISIX_HOSTNAME",
  "KEYCLOAK_DB_PASSWORD",
  "KEYCLOAK_ADMIN_PASSWORD",
  "BALLERINE_DB_PASSWORD",
  "BALLERINE_REDIS_PASSWORD",
  "BALLERINE_WEBHOOK_SECRET"
] as const;

type RequiredKey = (typeof REQUIRED_KEYS)[number];

export const ensureEnv = (envPath: string): void => {
  const resolved = path.resolve(process.cwd(), envPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Missing env file at ${resolved}`);
  }
  const content = fs.readFileSync(resolved, "utf8");
  const entries = Object.fromEntries(
    content
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const [key, ...rest] = line.split("=");
        return [key, rest.join("=")];
      })
  ) as Record<string, string>;

  const missing = REQUIRED_KEYS.filter((key: RequiredKey) => !entries[key]?.length);
  if (missing.length) {
    throw new Error(`Missing required env keys: ${missing.join(", ")}`);
  }
};
