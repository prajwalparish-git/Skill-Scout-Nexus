import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { E2E_DIR, FRONTEND_DIR, REPO_ROOT } from "./lib/config.ts";
import { ALL_FEATURES, formatTestName, type FeatureId, type Tier } from "./lib/tiers.ts";

export interface ParsedCliArgs {
  mode: "run" | "list" | "unit" | "typecheck" | "help";
  tier: Tier | "all";
  features: FeatureId[];
  reporter: "spec" | "tap";
}

export interface DiscoveredTest {
  file: string;
  tier: Tier;
  feature: FeatureId;
  title: string;
  fullName: string;
}

const VALID_FEATURES = new Set<string>(ALL_FEATURES);

export function parseCliArgs(argv: readonly string[]): ParsedCliArgs {
  let mode: ParsedCliArgs["mode"] = "run";
  let tier: ParsedCliArgs["tier"] = "all";
  const features: FeatureId[] = [];
  let reporter: ParsedCliArgs["reporter"] = "spec";

  for (const rawArg of argv) {
    if (rawArg === "--help" || rawArg === "-h") {
      mode = "help";
    } else if (rawArg === "--list") {
      mode = "list";
    } else if (rawArg === "--unit") {
      mode = "unit";
    } else if (rawArg === "--typecheck") {
      mode = "typecheck";
    } else if (rawArg.startsWith("--tier=")) {
      const val = rawArg.slice("--tier=".length).trim().toLowerCase();
      if (val === "all") {
        tier = "all";
      } else if (val === "1" || val === "2" || val === "3" || val === "4") {
        tier = Number(val) as Tier;
      } else {
        throw new Error(`Invalid --tier value "${val}". Expected 1, 2, 3, 4, or all.`);
      }
    } else if (rawArg.startsWith("--feature=")) {
      const list = rawArg
        .slice("--feature=".length)
        .split(",")
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean);
      for (const feat of list) {
        if (!VALID_FEATURES.has(feat)) {
          throw new Error(`Invalid --feature value "${feat}". Expected F1..F15.`);
        }
        if (!features.includes(feat as FeatureId)) {
          features.push(feat as FeatureId);
        }
      }
    } else if (rawArg.startsWith("--reporter=")) {
      const val = rawArg.slice("--reporter=".length).trim().toLowerCase();
      if (val !== "spec" && val !== "tap") {
        throw new Error(`Invalid --reporter value "${val}". Expected spec or tap.`);
      }
      reporter = val;
    } else {
      throw new Error(`Unknown CLI argument: ${rawArg}`);
    }
  }

  return { mode, tier, features, reporter };
}

export function extractTestsFromSource(file: string, source: string): DiscoveredTest[] {
  const discovered: DiscoveredTest[] = [];
  const pattern = /tierIt\(\s*([1-4])\s*,\s*["'](F\d{1,2})["']\s*,\s*(["'`])((?:\\.|(?!\3)[^\\])*)\3/g;

  for (const match of source.matchAll(pattern)) {
    const tier = Number(match[1]) as Tier;
    const feature = match[2] as FeatureId;
    if (!VALID_FEATURES.has(feature)) continue;
    const rawTitle = match[4].replace(/\\(["'`\\])/g, "$1");
    discovered.push({
      file,
      tier,
      feature,
      title: rawTitle,
      fullName: formatTestName(tier, feature, rawTitle),
    });
  }
  return discovered;
}

export function scanTestFiles(
  testsDir: string,
  filter?: { tier?: Tier | "all"; features?: readonly FeatureId[] },
): DiscoveredTest[] {
  if (!fs.existsSync(testsDir)) return [];
  const entries = fs
    .readdirSync(testsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".test.ts"))
    .map((entry) => entry.name)
    .sort();

  const all: DiscoveredTest[] = [];
  for (const name of entries) {
    const fullPath = path.join(testsDir, name);
    const source = fs.readFileSync(fullPath, "utf8");
    for (const item of extractTestsFromSource(name, source)) {
      if (filter?.tier && filter.tier !== "all" && item.tier !== filter.tier) continue;
      if (filter?.features && filter.features.length > 0 && !filter.features.includes(item.feature)) {
        continue;
      }
      all.push(item);
    }
  }
  return all;
}

function listFilesInDir(dir: string, suffix: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(suffix))
    .map((entry) => path.join(dir, entry.name))
    .sort();
}

function runTypecheck(): number {
  const tscBin = path.join(
    FRONTEND_DIR,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  if (!fs.existsSync(tscBin)) {
    console.error(`TypeScript compiler not found at ${tscBin}. Run npm install in frontend/.`);
    return 1;
  }
  const tsconfigPath = path.join(E2E_DIR, "tsconfig.json");
  const result = spawnSync(tscBin, ["-p", tsconfigPath, "--noEmit"], {
    cwd: REPO_ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status ?? 1;
}

function runUnitTests(reporter: "spec" | "tap"): number {
  const unitFiles = listFilesInDir(path.join(E2E_DIR, "unit"), ".test.ts");
  if (unitFiles.length === 0) {
    console.error("No unit test files found under e2e/unit/.");
    return 1;
  }
  const result = spawnSync(
    process.execPath,
    ["--test", `--test-reporter=${reporter}`, ...unitFiles],
    {
      cwd: REPO_ROOT,
      stdio: "inherit",
    },
  );
  return result.status ?? 1;
}

function runList(args: ParsedCliArgs): number {
  const testsDir = path.join(E2E_DIR, "tests");
  const discovered = scanTestFiles(testsDir, { tier: args.tier, features: args.features });
  const byTier: Record<string, number> = { T1: 0, T2: 0, T3: 0, T4: 0 };
  const byFeature = new Map<string, number>();
  const byFile = new Map<string, number>();

  for (const item of discovered) {
    byTier[`T${item.tier}`] += 1;
    byFeature.set(item.feature, (byFeature.get(item.feature) ?? 0) + 1);
    byFile.set(item.file, (byFile.get(item.file) ?? 0) + 1);
  }

  console.log(`Discovered ${discovered.length} E2E test(s) [tier=${args.tier}, features=${args.features.join(",") || "all"}]`);
  console.log("By Tier:", JSON.stringify(byTier));
  console.log("By Feature:", JSON.stringify(Object.fromEntries([...byFeature.entries()].sort())));
  console.log("By File:", JSON.stringify(Object.fromEntries([...byFile.entries()].sort())));
  for (const item of discovered) {
    console.log(`  ${item.file}: ${item.fullName}`);
  }

  if (discovered.length === 0) {
    console.error("Zero matching tests discovered.");
    return 1;
  }
  return 0;
}

function buildNamePattern(args: ParsedCliArgs): string {
  const tierPart = args.tier === "all" ? "\\[T[1-4]\\]" : `\\[T${args.tier}\\]`;
  const featPart =
    args.features.length > 0 ? `\\[(?:${args.features.join("|")})\\]` : "\\[F\\d{1,2}\\]";
  return `${tierPart}${featPart}`;
}

function runE2ETests(args: ParsedCliArgs): number {
  const testsDir = path.join(E2E_DIR, "tests");
  const discovered = scanTestFiles(testsDir, { tier: args.tier, features: args.features });
  if (discovered.length === 0) {
    console.error(`No tests matched tier=${args.tier} features=${args.features.join(",") || "all"}.`);
    return 1;
  }

  const targetFiles = [...new Set(discovered.map((item) => path.join(testsDir, item.file)))];
  const pattern = buildNamePattern(args);

  const result = spawnSync(
    process.execPath,
    [
      "--test",
      `--test-reporter=${args.reporter}`,
      `--test-name-pattern=${pattern}`,
      ...targetFiles,
    ],
    {
      cwd: REPO_ROOT,
      stdio: "inherit",
    },
  );
  return result.status ?? 1;
}

function printHelp(): void {
  console.log(`Skill Scout Nexus E2E Runner

Usage:
  node e2e/run.ts [--tier=1|2|3|4|all] [--feature=F1[,F2...]] [--reporter=spec|tap]
  node e2e/run.ts --list [--tier=...] [--feature=...]
  node e2e/run.ts --unit [--reporter=spec|tap]
  node e2e/run.ts --typecheck
`);
}

function main(): number {
  try {
    const args = parseCliArgs(process.argv.slice(2));
    if (args.mode === "help") {
      printHelp();
      return 0;
    }
    if (args.mode === "typecheck") return runTypecheck();
    if (args.mode === "unit") return runUnitTests(args.reporter);
    if (args.mode === "list") return runList(args);
    return runE2ETests(args);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

const isEntrypoint =
  typeof process.argv[1] === "string" &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isEntrypoint) {
  process.exitCode = main();
}
