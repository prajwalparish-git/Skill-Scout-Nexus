import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DEGREE_STATUSES = ["Completed", "Pursuing"] as const;
const DIFFICULTIES = new Set(["easy", "medium", "hard"]);
const BLOOM_LEVELS = new Set(["remember", "understand", "apply", "analyze"]);
const LETTERS = ["A", "B", "C", "D"] as const;
const GRADUATE_LEVELS = new Set(["Bachelor's", "Master's", "Doctorate"]);
const POSTGRAD_LEVELS = new Set(["Master's", "Doctorate"]);
const DEFAULT_DOMAIN_ID = "cs";

type RawRoleEligibility = {
  degrees?: string[];
  fields?: string[];
};

type RawRole = {
  name: string;
  category: string;
  description: string;
  recommended_degree: string;
  eligibility?: RawRoleEligibility;
  ats_keywords: string[];
  sample_projects: Array<{ title: string; tech: string; bullets: string[] }>;
};

type RawDomain = {
  id: string;
  name: string;
  stream?: string;
  icon?: string;
  description?: string;
  topics: string[];
  core_topics?: number;
  code_space?: boolean;
  roles: RawRole[];
};

type RawCareerCatalog = {
  domains: RawDomain[];
};

type RawDegree = {
  code: string;
  name: string;
  level: string;
  field?: string;
  aliases?: string[];
};

type RawDegreesFile = {
  levels: string[];
  degrees: RawDegree[];
  groups?: Record<string, string[]>;
};

type RawBankTopicsFile = {
  topics: Record<string, string | null>;
};

type RawRoleSkillsFile = {
  roles: Record<string, Record<string, string | null>>;
};

type RawStudyLibraryFile = {
  checked: string;
  levels: string[];
  books: unknown[];
  repo_categories: unknown[];
  repos: unknown[];
};

export type RoleFit = {
  role: string;
  domain_id: string;
  domain_name: string;
  eligible_now: boolean;
  via: string;
};

export class DegreeQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DegreeQueryError";
  }
}

type CachedData = {
  repoRoot: string;
  careerCatalog: RawCareerCatalog;
  degreesFile: RawDegreesFile;
  bankCounts: Record<string, Record<string, number>>;
  studyLibrary: RawStudyLibraryFile;
  roleSkills: RawRoleSkillsFile;
};

const globalCache = globalThis as typeof globalThis & {
  __ssnCatalogDataCache?: CachedData;
};

function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "data", "career_catalog.json"))) {
    return cwd;
  }
  const parent = path.resolve(cwd, "..");
  if (fs.existsSync(path.join(parent, "data", "career_catalog.json"))) {
    return parent;
  }
  throw new Error(`Could not locate data/career_catalog.json from working directory ${cwd}.`);
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

/**
 * Matches piq/checks.py:text_hash(text):
 * sha1(re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()).hexdigest()[:16]
 */
function textHash(text: string): string {
  const norm = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return createHash("sha1").update(norm, "utf8").digest("hex").slice(0, 16);
}

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped "" quotes,
 * embedded commas, and CRLF/LF newlines inside or outside quotes.
 */
function parseCsvRecords(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/**
 * Matches piq/question_bank.py:_questions() & counts()
 */
function computeBankCounts(repoRoot: string): Record<string, Record<string, number>> {
  const csvPath = path.join(repoRoot, "data", "questions", "mcq_bank.csv");
  if (!fs.existsSync(csvPath)) {
    return {};
  }

  const topicMapPath = path.join(repoRoot, "data", "bank_topics.json");
  const mapping = readJson<RawBankTopicsFile>(topicMapPath).topics;
  const records = parseCsvRecords(fs.readFileSync(csvPath, "utf8"));
  if (records.length < 2) {
    return {};
  }

  const headers = records[0].map((h) => h.trim());
  const col = (name: string) => headers.indexOf(name);
  const idxTopic = col("topic");
  const idxDifficulty = col("difficulty");
  const idxQuestion = col("question");
  const idxOptA = col("option_a");
  const idxOptB = col("option_b");
  const idxOptC = col("option_c");
  const idxOptD = col("option_d");
  const idxCorrect = col("correct_option");
  const idxBloom = col("bloom_level");

  if (
    idxTopic < 0 ||
    idxDifficulty < 0 ||
    idxQuestion < 0 ||
    idxOptA < 0 ||
    idxOptB < 0 ||
    idxOptC < 0 ||
    idxOptD < 0 ||
    idxCorrect < 0
  ) {
    return {};
  }

  const counts: Record<string, Record<string, number>> = {};
  const seen = new Set<string>();

  for (let r = 1; r < records.length; r += 1) {
    const row = records[r];
    if (row.length === 1 && row[0].trim() === "") {
      continue;
    }

    const rawTopic = (row[idxTopic] ?? "").trim();
    const mappedTopic = Object.prototype.hasOwnProperty.call(mapping, rawTopic)
      ? mapping[rawTopic]
      : null;
    const difficulty = (row[idxDifficulty] ?? "").trim().toLowerCase();

    if (!mappedTopic || !DIFFICULTIES.has(difficulty)) {
      continue;
    }

    const options = [
      (row[idxOptA] ?? "").trim(),
      (row[idxOptB] ?? "").trim(),
      (row[idxOptC] ?? "").trim(),
      (row[idxOptD] ?? "").trim(),
    ];
    const letter = (row[idxCorrect] ?? "").trim().toUpperCase();
    if (
      !(LETTERS as readonly string[]).includes(letter) ||
      options.some((o) => o.length === 0) ||
      new Set(options.map((o) => o.toLowerCase())).size < 4
    ) {
      continue;
    }

    const questionText = (row[idxQuestion] ?? "").trim();
    if (questionText.length < 10) {
      continue;
    }

    const bloomLevel =
      idxBloom >= 0
        ? (row[idxBloom] ?? "").trim().toLowerCase() || "understand"
        : "understand";
    if (!BLOOM_LEVELS.has(bloomLevel)) {
      continue;
    }

    const hash = textHash(questionText);
    if (seen.has(hash)) {
      continue;
    }
    seen.add(hash);

    if (!counts[mappedTopic]) {
      counts[mappedTopic] = {};
    }
    counts[mappedTopic][difficulty] = (counts[mappedTopic][difficulty] ?? 0) + 1;
  }

  return counts;
}

function getData(): CachedData {
  if (globalCache.__ssnCatalogDataCache) {
    return globalCache.__ssnCatalogDataCache;
  }

  const repoRoot = resolveRepoRoot();
  const dataDir = path.join(repoRoot, "data");
  const cached: CachedData = {
    repoRoot,
    careerCatalog: readJson<RawCareerCatalog>(path.join(dataDir, "career_catalog.json")),
    degreesFile: readJson<RawDegreesFile>(path.join(dataDir, "degrees.json")),
    bankCounts: computeBankCounts(repoRoot),
    studyLibrary: readJson<RawStudyLibraryFile>(path.join(dataDir, "study_library.json")),
    roleSkills: readJson<RawRoleSkillsFile>(path.join(dataDir, "role_skills.json")),
  };
  globalCache.__ssnCatalogDataCache = cached;
  return cached;
}

export function getCatalogPayload() {
  const { careerCatalog, degreesFile, bankCounts } = getData();
  return {
    domains: careerCatalog.domains.map((d) => ({
      id: d.id,
      name: d.name,
      icon: d.icon ?? "work",
      description: d.description ?? "",
      topics: d.topics.map((t) => ({ name: t, bank: bankCounts[t] ?? {} })),
      roles: d.roles,
    })),
    degrees: degreesFile.degrees.map((d) => ({ code: d.code, name: d.name })),
    statuses: [...DEGREE_STATUSES],
  };
}

function domainOfRole(domains: RawDomain[], roleName: string): RawDomain {
  const found = domains.find((d) => d.roles.some((r) => r.name === roleName));
  if (found) return found;
  return domains.find((d) => d.id === DEFAULT_DOMAIN_ID) ?? domains[0];
}

export function getLibraryPayload() {
  const { careerCatalog, studyLibrary, roleSkills } = getData();
  const domains = careerCatalog.domains;

  const roles: Record<string, { domain: string; topics: string[]; skills: string[] }> = {};
  for (const [role, skillsMap] of Object.entries(roleSkills.roles)) {
    const dom = domainOfRole(domains, role);
    const core = dom.topics.slice(0, dom.core_topics ?? 1);
    const wanted = new Set<string>(core);
    for (const topic of Object.values(skillsMap)) {
      if (topic) wanted.add(topic);
    }
    roles[role] = {
      domain: dom.id,
      topics: dom.topics.filter((t) => wanted.has(t)),
      skills: Object.keys(skillsMap),
    };
  }

  return {
    checked: studyLibrary.checked,
    levels: studyLibrary.levels,
    domains: domains.map((d) => ({ id: d.id, name: d.name })),
    roles,
    books: studyLibrary.books,
    repo_categories: studyLibrary.repo_categories,
    repos: studyLibrary.repos,
  };
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter(Boolean);
}

function sameWord(a: string, b: string): boolean {
  return a === b || `${a}s` === b || `${b}s` === a || `${a}es` === b || `${b}es` === a;
}

function evidenced(skill: string, words: string[]): boolean {
  const phrase = tokens(skill);
  if (phrase.length === 0) return false;
  for (let i = 0; i <= words.length - phrase.length; i += 1) {
    let allMatch = true;
    for (let j = 0; j < phrase.length; j += 1) {
      if (!sameWord(phrase[j], words[i + j])) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }
  return false;
}

function expandDegrees(accepted: string[], degreesFile: RawDegreesFile): Set<string> {
  const groups = degreesFile.groups ?? {};
  const out = new Set<string>();
  for (const item of accepted) {
    if (item === "@any_graduate") {
      for (const d of degreesFile.degrees) {
        if (GRADUATE_LEVELS.has(d.level) && d.code !== "Other") {
          out.add(d.code);
        }
      }
    } else if (item === "@any_postgraduate") {
      for (const d of degreesFile.degrees) {
        if (POSTGRAD_LEVELS.has(d.level)) {
          out.add(d.code);
        }
      }
    } else if (item.startsWith("@")) {
      const groupMembers = groups[item.slice(1)] ?? [];
      for (const code of groupMembers) {
        out.add(code);
      }
    } else {
      out.add(item);
    }
  }
  return out;
}

export function getRolesForDegree(
  code: string,
  specialization: string,
  status: string,
): RoleFit[] {
  const { careerCatalog, degreesFile } = getData();
  const degreeObj = degreesFile.degrees.find((d) => d.code === code);
  if (!degreeObj) {
    throw new DegreeQueryError(`Unknown degree '${code}'.`);
  }
  if (!(DEGREE_STATUSES as readonly string[]).includes(status)) {
    throw new DegreeQueryError(`Status must be one of ${DEGREE_STATUSES.join(", ")}.`);
  }

  const trimmedSpec = specialization.trim();
  const eligibleNow = status !== "Pursuing";
  const via = (() => {
    let text: string;
    if (code === "Other" || !code) {
      text = trimmedSpec || "Other qualification";
    } else {
      text = trimmedSpec ? `${code} in ${trimmedSpec}` : code;
    }
    if (status === "Pursuing") {
      text += " (pursuing)";
    }
    return text;
  })();

  const ownWords = tokens(`${degreeObj.field ?? ""} ${trimmedSpec}`);
  const out: RoleFit[] = [];

  for (const d of careerCatalog.domains) {
    for (const r of d.roles) {
      const elig = r.eligibility;
      if (!elig) continue;
      const acceptedCodes = expandDegrees(elig.degrees ?? [], degreesFile);
      if (!acceptedCodes.has(code)) continue;
      const fields = elig.fields ?? [];
      if (fields.length > 0 && !fields.some((f) => evidenced(f, ownWords))) {
        continue;
      }
      out.push({
        role: r.name,
        domain_id: d.id,
        domain_name: d.name,
        eligible_now: eligibleNow,
        via,
      });
    }
  }

  return out.sort((a, b) => Number(b.eligible_now) - Number(a.eligible_now));
}
