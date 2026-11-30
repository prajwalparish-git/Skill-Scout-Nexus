import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { E2E_DIR, resolveBaseUrl, resolveMailOutboxPath } from "../lib/config.ts";
import {
  CleanupRegistry,
  extractCodeFromOutboxText,
  makeOrgIdentity,
  makeProjectPayload,
  makeStudentIdentity,
} from "../lib/factories.ts";
import {
  listSampleResumes,
  loadCareerCatalog,
  loadDegrees,
  loadInterviewTracks,
  loadOrgStudentsTemplateCsv,
  loadRoleSkills,
  loadSampleResume,
  loadStudyLibrary,
} from "../lib/fixtures.ts";
import { CookieJar } from "../lib/http.ts";
import { formatTestName } from "../lib/tiers.ts";
import { extractTestsFromSource, parseCliArgs, scanTestFiles } from "../run.ts";

describe("E2E Harness Offline Unit Tests", () => {
  it("resolveBaseUrl honors E2E_BASE_URL, NEXT_BASE_URL, strips trailing slashes, and defaults to 127.0.0.1:3000", () => {
    assert.equal(resolveBaseUrl({}), "http://127.0.0.1:3000");
    assert.equal(resolveBaseUrl({ NEXT_BASE_URL: "http://localhost:3100/" }), "http://localhost:3100");
    assert.equal(
      resolveBaseUrl({
        E2E_BASE_URL: "https://staging.example.test///",
        NEXT_BASE_URL: "http://localhost:3100",
      }),
      "https://staging.example.test",
    );
    assert.throws(() => resolveBaseUrl({ E2E_BASE_URL: "ftp://invalid.test" }), /Unsupported E2E base URL/);
  });

  it("resolveMailOutboxPath resolves default and custom relative/absolute paths", () => {
    const def = resolveMailOutboxPath({});
    assert.ok(def.endsWith(path.join("data", ".mail_outbox.log")));
    const rel = resolveMailOutboxPath({ E2E_MAIL_OUTBOX: "data/test.log" });
    assert.ok(path.isAbsolute(rel) && rel.endsWith(path.join("data", "test.log")));
  });

  it("CookieJar parses Set-Cookie attributes, filters by path, and handles deletion via Max-Age=0 or expired Expires", () => {
    const jar = new CookieJar();
    jar.applySetCookieHeaders([
      "ssn_session=tok123; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800",
      "ssn_device=dev456; Path=/; HttpOnly; SameSite=Lax",
      "ssn_org_session=org789; Path=/org; HttpOnly",
    ]);

    assert.equal(jar.has("ssn_session"), true);
    assert.equal(jar.get("ssn_session")?.httpOnly, true);
    assert.equal(jar.get("ssn_session")?.sameSite, "Lax");
    assert.match(jar.headerString("/dashboard"), /ssn_session=tok123/);
    assert.match(jar.headerString("/dashboard"), /ssn_device=dev456/);
    assert.doesNotMatch(jar.headerString("/dashboard"), /ssn_org_session=org789/);
    assert.match(jar.headerString("/org/overview"), /ssn_org_session=org789/);

    // Deletion via Max-Age=0 and past Expires
    jar.applySetCookieHeaders([
      "ssn_session=; Path=/; Max-Age=0",
      "ssn_device=gone; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    ]);
    assert.equal(jar.has("ssn_session"), false);
    assert.equal(jar.has("ssn_device"), false);
    assert.equal(jar.has("ssn_org_session"), true);
  });

  it("factories produce valid non-colliding identities and execute CleanupRegistry in LIFO order", async () => {
    const s1 = makeStudentIdentity();
    const s2 = makeStudentIdentity();
    assert.notEqual(s1.username, s2.username);
    assert.notEqual(s1.email, s2.email);
    assert.match(s1.username, /^[a-z0-9][a-z0-9._-]{2,19}$/);
    assert.ok(s1.password.length >= 8 && /[a-z]/i.test(s1.password) && /\d/.test(s1.password));
    assert.equal(s1.password.toLowerCase().includes(s1.username), false);

    const org = makeOrgIdentity();
    assert.ok(org.orgName.length > 0 && org.adminEmail.includes("@"));

    const proj = makeProjectPayload();
    assert.ok(proj.repo_url.startsWith("https://"));

    const order: string[] = [];
    const cleanup = new CleanupRegistry();
    cleanup.register(() => {
      order.push("first");
    });
    cleanup.register(() => {
      order.push("second");
    });
    const errors = await cleanup.runAll();
    assert.equal(errors.length, 0);
    assert.deepEqual(order, ["second", "first"]);
  });

  it("extractCodeFromOutboxText extracts the latest 9-digit verification code for the target recipient", () => {
    const sampleOutbox = [
      "--- 2026-11-29T07:00:00+00:00 to other@example.test: Your Skill Scout Nexus sign-in code",
      "Hello Other,",
      "",
      "    999-888-777",
      "",
      "--- 2026-11-29T07:01:00+00:00 to target@example.test: Your Skill Scout Nexus sign-in code",
      "Hello Target,",
      "",
      "    111-222-333",
      "",
      "--- 2026-11-29T07:02:00+00:00 to target@example.test: Your Skill Scout Nexus sign-in code",
      "Hello Target,",
      "",
      "    456-789-012",
      "",
    ].join("\n");

    assert.equal(extractCodeFromOutboxText(sampleOutbox, "TARGET@example.test"), "456-789-012");
    assert.equal(extractCodeFromOutboxText(sampleOutbox, "other@example.test"), "999-888-777");
    assert.equal(extractCodeFromOutboxText(sampleOutbox, "missing@example.test"), null);
  });

  it("fixtures load real data/*.json catalogs, sample resumes, and org_students_template.csv offline", async () => {
    const [catalog, roleSkills, degrees, tracks, library, resumeNames, csv] = await Promise.all([
      loadCareerCatalog(),
      loadRoleSkills(),
      loadDegrees(),
      loadInterviewTracks(),
      loadStudyLibrary(),
      listSampleResumes(),
      loadOrgStudentsTemplateCsv(),
    ]);

    assert.ok(catalog.domains.length >= 10);
    assert.ok(Object.keys(roleSkills.roles).length >= 50);
    assert.ok(degrees.degrees.some((d) => d.code === "B.Tech"));
    assert.ok(Array.isArray(tracks.domains.cs) && tracks.domains.cs.length > 0);
    assert.ok(library.books.length > 0 && library.repos.length > 0);
    assert.ok(resumeNames.includes("python_developer.txt"));
    const sample = await loadSampleResume("python_developer.txt");
    assert.match(sample.text, /Python/);
    assert.deepEqual(csv.headers, ["name", "email", "main_domain", "subdomain", "target_role", "phone", "batch_year"]);
    assert.ok(csv.rows.length >= 4);
  });

  it("run.ts CLI parser and static test scanner work deterministically without running test modules", async () => {
    const parsed = parseCliArgs(["--list", "--tier=2", "--feature=F1,F4", "--reporter=tap"]);
    assert.equal(parsed.mode, "list");
    assert.equal(parsed.tier, 2);
    assert.deepEqual(parsed.features, ["F1", "F4"]);
    assert.equal(parsed.reporter, "tap");

    assert.throws(() => parseCliArgs(["--tier=9"]), /Invalid --tier/);
    assert.throws(() => parseCliArgs(["--feature=F99"]), /Invalid --feature/);

    assert.equal(formatTestName(1, "F1", "health check"), "[T1][F1] health check");

    const extracted = extractTestsFromSource(
      "sample.test.ts",
      `
        tierIt(1, "F1", "first test", async () => {});
        tierIt(
          2,
          "F15",
          "multiline test",
          () => {},
        );
      `,
    );
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0].fullName, "[T1][F1] first test");
    assert.equal(extracted[1].fullName, "[T2][F15] multiline test");

    // Verify real e2e/tests discovery returns >=60 tests for E2E-1
    const discovered = scanTestFiles(path.join(E2E_DIR, "tests"));
    assert.ok(discovered.length >= 60, `Expected >=60 tests, discovered ${discovered.length}`);
    void os.tmpdir();
    void fs.constants;
  });
});
