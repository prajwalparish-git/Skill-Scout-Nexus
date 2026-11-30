import fs from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "./config.ts";

export interface CatalogRole {
  name: string;
  category: string;
  description: string;
  recommended_degree: string;
  eligibility?: { degrees?: string[]; fields?: string[] };
  ats_keywords: string[];
  sample_projects: { title: string; tech: string; bullets: string[] }[];
}

export interface CatalogDomain {
  id: string;
  name: string;
  stream: string;
  icon: string;
  description: string;
  topics: string[];
  core_topics: string[];
  code_space: boolean;
  roles: CatalogRole[];
}

export interface CareerCatalog {
  domains: CatalogDomain[];
}

export interface RoleSkillsData {
  roles: Record<string, Record<string, string | null>>;
  aliases: Record<string, string>;
}

export interface DegreeEntry {
  code: string;
  name: string;
  level: string;
  aliases?: string[];
}

export interface DegreesData {
  levels: string[];
  degrees: DegreeEntry[];
  groups: Record<string, string[]>;
  streams: Record<string, string[]>;
}

export interface InterviewTrackEntry {
  name: string;
  focus: string;
}

export interface InterviewTracksData {
  domains: Record<string, InterviewTrackEntry[]>;
  degree_tracks: Record<string, InterviewTrackEntry[]>;
}

export interface StudyLibraryData {
  checked: string;
  levels: string[];
  repo_categories: { id: string; name: string; blurb: string }[];
  books: Record<string, unknown>[];
  repos: Record<string, unknown>[];
}

async function readJsonFixture<T>(relPath: string): Promise<T> {
  const fullPath = path.join(DATA_DIR, relPath);
  const raw = await fs.readFile(fullPath, "utf8");
  return JSON.parse(raw) as T;
}

export async function loadCareerCatalog(): Promise<CareerCatalog> {
  return readJsonFixture<CareerCatalog>("career_catalog.json");
}

export async function loadRoleSkills(): Promise<RoleSkillsData> {
  return readJsonFixture<RoleSkillsData>("role_skills.json");
}

export async function loadDegrees(): Promise<DegreesData> {
  return readJsonFixture<DegreesData>("degrees.json");
}

export async function loadInterviewTracks(): Promise<InterviewTracksData> {
  return readJsonFixture<InterviewTracksData>("interview_tracks.json");
}

export async function loadStudyLibrary(): Promise<StudyLibraryData> {
  return readJsonFixture<StudyLibraryData>("study_library.json");
}

export async function listSampleResumes(): Promise<string[]> {
  const dir = path.join(DATA_DIR, "sample_resumes");
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".txt"))
    .map((entry) => entry.name)
    .sort();
}

export async function loadSampleResume(filename: string): Promise<{ filename: string; path: string; text: string }> {
  const fullPath = path.join(DATA_DIR, "sample_resumes", filename);
  const text = await fs.readFile(fullPath, "utf8");
  return { filename, path: fullPath, text };
}

export async function loadOrgStudentsTemplateCsv(): Promise<{
  raw: string;
  headers: string[];
  rows: Record<string, string>[];
}> {
  const fullPath = path.join(DATA_DIR, "templates", "org_students_template.csv");
  const raw = await fs.readFile(fullPath, "utf8");
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { raw, headers: [], rows: [] };
  }
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cols = line.split(",");
    const row: Record<string, string> = {};
    for (let i = 0; i < headers.length; i += 1) {
      row[headers[i]] = (cols[i] ?? "").trim();
    }
    return row;
  });
  return { raw, headers, rows };
}
