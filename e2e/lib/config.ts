import path from "node:path";
import { fileURLToPath } from "node:url";

const THIS_FILE = fileURLToPath(import.meta.url);
const LIB_DIR = path.dirname(THIS_FILE);

export const E2E_DIR: string = path.resolve(LIB_DIR, "..");
export const REPO_ROOT: string = path.resolve(E2E_DIR, "..");
export const DATA_DIR: string = path.join(REPO_ROOT, "data");
export const FRONTEND_DIR: string = path.join(REPO_ROOT, "frontend");
export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_BASE_URL = "http://127.0.0.1:3000";
export const DEFAULT_MAIL_OUTBOX: string = path.join(DATA_DIR, ".mail_outbox.log");

export function resolveBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.E2E_BASE_URL ?? env.NEXT_BASE_URL ?? DEFAULT_BASE_URL).trim();
  const normalized = raw.replace(/\/+$/, "");
  const parsed = new URL(normalized);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported E2E base URL protocol: ${parsed.protocol}`);
  }
  return normalized;
}

export function resolveMailOutboxPath(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.E2E_MAIL_OUTBOX ?? env.MAIL_OUTBOX_PATH ?? "").trim();
  if (!raw) return DEFAULT_MAIL_OUTBOX;
  return path.isAbsolute(raw) ? raw : path.resolve(REPO_ROOT, raw);
}
