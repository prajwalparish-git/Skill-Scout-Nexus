import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { resolveMailOutboxPath } from "./config.ts";
import { E2EClient } from "./http.ts";

export interface StudentIdentity {
  name: string;
  username: string;
  email: string;
  password: string;
  targetRole: string;
}

export interface OrgIdentity {
  orgName: string;
  orgType: string;
  adminName: string;
  adminEmail: string;
  password: string;
}

export interface ProjectPayload {
  name: string;
  repo_url: string;
  status: "Idea" | "In progress" | "Done";
  summary: string;
  tech_stack: string;
  on_resume: boolean;
}

function uniqueTag(): string {
  const ts = Date.now().toString(36).slice(-4);
  const rand = crypto.randomBytes(3).toString("hex");
  return `${ts}${rand}`;
}

export function makeStudentIdentity(overrides: Partial<StudentIdentity> = {}): StudentIdentity {
  const tag = uniqueTag();
  return {
    name: overrides.name ?? `E2E Student ${tag}`,
    // Must match ^[a-z0-9][a-z0-9._-]{2,19}$
    username: overrides.username ?? `e2e_${tag}`.slice(0, 20),
    email: overrides.email ?? `e2e.${tag}@example.test`,
    // Must be 8..128 chars with letters & digits and NOT contain username or email local-part
    password: overrides.password ?? `Str0ngPass!${crypto.randomBytes(3).toString("hex")}`,
    targetRole: overrides.targetRole ?? "Software Engineer",
  };
}

export function makeOrgIdentity(overrides: Partial<OrgIdentity> = {}): OrgIdentity {
  const tag = uniqueTag();
  return {
    orgName: overrides.orgName ?? `E2E Institute ${tag}`,
    orgType: overrides.orgType ?? "College / University",
    adminName: overrides.adminName ?? `Admin ${tag}`,
    adminEmail: overrides.adminEmail ?? `org.admin.${tag}@example.test`,
    password: overrides.password ?? `OrgPass!${crypto.randomBytes(4).toString("hex")}9`,
  };
}

export function makeProjectPayload(overrides: Partial<ProjectPayload> = {}): ProjectPayload {
  const tag = uniqueTag();
  return {
    name: overrides.name ?? `e2e-project-${tag}`,
    repo_url: overrides.repo_url ?? `https://github.com/example/e2e-project-${tag}`,
    status: overrides.status ?? "In progress",
    summary: overrides.summary ?? "Automated E2E verification project for computing portfolio tracking.",
    tech_stack: overrides.tech_stack ?? "TypeScript, Python, SQLite",
    on_resume: overrides.on_resume ?? true,
  };
}

export class CleanupRegistry {
  private readonly callbacks: Array<() => Promise<void> | void> = [];

  register(fn: () => Promise<void> | void): void {
    this.callbacks.push(fn);
  }

  async runAll(opts: { throwOnError?: boolean } = {}): Promise<Error[]> {
    const errors: Error[] = [];
    while (this.callbacks.length > 0) {
      const fn = this.callbacks.pop();
      if (!fn) continue;
      try {
        await fn();
      } catch (err) {
        errors.push(err instanceof Error ? err : new Error(String(err)));
      }
    }
    if (opts.throwOnError && errors.length > 0) {
      throw new AggregateError(errors, `CleanupRegistry failed with ${errors.length} error(s)`);
    }
    return errors;
  }
}

/**
 * Extracts the latest 9-digit verification code written by core/mailer.py for `recipientEmail`.
 * Format in data/.mail_outbox.log:
 *   --- 2026-11-29T07:50:00+00:00 to user@example.test: Your Skill Scout Nexus sign-in code
 *   ...
 *       123-456-789
 */
export function extractCodeFromOutboxText(content: string, recipientEmail: string): string | null {
  const target = recipientEmail.trim().toLowerCase();
  const blocks = content.split(/^---\s+/m).filter(Boolean);
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const block = blocks[i];
    const headerEnd = block.indexOf("\n");
    const headerLine = (headerEnd === -1 ? block : block.slice(0, headerEnd)).toLowerCase();
    if (!headerLine.includes(` to ${target}:`)) continue;
    const dashed = /\b(\d{3}-\d{3}-\d{3})\b/.exec(block);
    if (dashed) return dashed[1];
    const plain = /\b(\d{9})\b/.exec(block);
    if (plain) return plain[1];
  }
  return null;
}

export async function readVerificationCodeFromOutbox(
  recipientEmail: string,
  opts: { outboxPath?: string; timeoutMs?: number; pollMs?: number } = {},
): Promise<string> {
  const outboxPath = opts.outboxPath ?? resolveMailOutboxPath();
  const timeoutMs = opts.timeoutMs ?? 3_000;
  const pollMs = opts.pollMs ?? 100;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() <= deadline) {
    try {
      const content = await fs.readFile(outboxPath, "utf8");
      const code = extractCodeFromOutboxText(content, recipientEmail);
      if (code) return code;
    } catch {
      // File may not exist yet; keep polling until deadline.
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  throw new Error(
    `Verification code for "${recipientEmail}" not found in outbox "${outboxPath}" within ${timeoutMs}ms. ` +
      `If SMTP_EMAIL/SMTP_APP_PASSWORD is enabled in .env, external SMTP delivery bypasses the local outbox; ` +
      `unset SMTP credentials or configure E2E_MAIL_OUTBOX for deterministic E2E code verification.`,
  );
}

export interface AuthModeInfo {
  local: boolean;
  signup_open: boolean;
}

export interface AuthenticatedStudentResult {
  identity: StudentIdentity;
  student: Record<string, unknown>;
  mode: AuthModeInfo;
}

export async function signUpAndAuthenticateStudent(
  client: E2EClient,
  identity: StudentIdentity = makeStudentIdentity(),
  opts: { cleanup?: CleanupRegistry; outboxPath?: string } = {},
): Promise<AuthenticatedStudentResult> {
  const meBefore = await client.getJson<{ student: unknown; mode: AuthModeInfo }>("/api/auth/me");
  assert.equal(meBefore.status, 200, `GET /api/auth/me failed: ${meBefore.rawText}`);
  const mode = meBefore.json?.mode ?? { local: false, signup_open: true };

  const signupRes = await client.postJson<{
    student?: Record<string, unknown>;
    step?: string;
    outbox?: boolean;
    detail?: string;
  }>("/api/auth/signup", {
    name: identity.name,
    username: identity.username,
    email: identity.email,
    password: identity.password,
    confirm: identity.password,
    target_role: identity.targetRole,
  });

  assert.equal(
    signupRes.status,
    200,
    `POST /api/auth/signup failed (${signupRes.status}): ${signupRes.rawText}`,
  );

  let student = signupRes.json?.student;
  if (!student && signupRes.json?.step) {
    if (signupRes.json.outbox === false) {
      throw new Error(
        `Signup returned step token with outbox=false (external SMTP active for ${identity.email}). ` +
          `Cannot read verification code automatically without local outbox fallback.`,
      );
    }
    const code = await readVerificationCodeFromOutbox(identity.email, { outboxPath: opts.outboxPath });
    const codeRes = await client.postJson<{ student?: Record<string, unknown>; detail?: string }>(
      "/api/auth/code",
      { step: signupRes.json.step, code },
    );
    assert.equal(
      codeRes.status,
      200,
      `POST /api/auth/code failed (${codeRes.status}): ${codeRes.rawText}`,
    );
    student = codeRes.json?.student;
  }

  assert.ok(student, `Expected authenticated student object after signup, got: ${signupRes.rawText}`);
  assert.ok(client.jar.has("ssn_session"), "Expected ssn_session cookie to be stored in CookieJar");

  if (opts.cleanup) {
    opts.cleanup.register(async () => {
      if (client.jar.has("ssn_session")) {
        await client.deleteJson("/api/auth/account", { confirm_username: identity.username });
      }
    });
  }

  return { identity, student, mode };
}
