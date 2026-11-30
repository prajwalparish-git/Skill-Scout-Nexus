import fs from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";

export interface PlaywrightProbeResult {
  available: boolean;
  packageName?: string;
  module?: unknown;
}

export function isBrowserRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.E2E_REQUIRE_BROWSER === "1";
}

export async function probePlaywright(): Promise<PlaywrightProbeResult> {
  if (process.env.E2E_SKIP_BROWSER === "1") {
    return { available: false };
  }
  const dynamicImport = new Function("specifier", "return import(specifier);") as (
    specifier: string,
  ) => Promise<unknown>;

  for (const pkg of ["playwright", "playwright-core"]) {
    try {
      const mod = await dynamicImport(pkg);
      return { available: true, packageName: pkg, module: mod };
    } catch {
      // Try next candidate package
    }
  }
  return { available: false };
}

export function findLocalBrowserExecutable(env: NodeJS.ProcessEnv = process.env): string | null {
  const candidates: string[] = [];
  if (process.platform === "win32") {
    const localAppData = env.LOCALAPPDATA ?? "";
    if (localAppData) {
      const msPlaywrightDir = path.join(localAppData, "ms-playwright");
      try {
        for (const entry of fs.readdirSync(msPlaywrightDir)) {
          if (entry.startsWith("chromium-")) {
            candidates.push(path.join(msPlaywrightDir, entry, "chrome-win64", "chrome.exe"));
            candidates.push(path.join(msPlaywrightDir, entry, "chrome-win", "chrome.exe"));
          }
        }
      } catch {
        // Directory absent
      }
    }
    candidates.push(
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    );
  } else {
    candidates.push("/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome");
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export interface BrowserSession {
  browser: unknown;
  page: unknown;
}

export async function withBrowser(
  t: TestContext,
  fn: (ctx: BrowserSession) => Promise<void>,
): Promise<void> {
  const probe = await probePlaywright();
  if (!probe.available || !probe.module) {
    const msg =
      "Playwright JS package is not installed; set E2E_REQUIRE_BROWSER=1 only after installing playwright/playwright-core.";
    if (isBrowserRequired()) {
      throw new Error(msg);
    }
    t.skip(msg);
    return;
  }

  const pw = probe.module as {
    chromium?: {
      launch: (opts: { headless: boolean; executablePath?: string }) => Promise<{
        newPage: () => Promise<unknown>;
        close: () => Promise<void>;
      }>;
    };
  };

  if (!pw.chromium) {
    const msg = `Loaded ${probe.packageName}, but chromium launcher is unavailable.`;
    if (isBrowserRequired()) throw new Error(msg);
    t.skip(msg);
    return;
  }

  const executablePath = findLocalBrowserExecutable() ?? undefined;
  const browser = await pw.chromium.launch({
    headless: true,
    ...(probe.packageName === "playwright-core" && executablePath ? { executablePath } : {}),
  });

  try {
    const page = await browser.newPage();
    await fn({ browser, page });
  } finally {
    await browser.close();
  }
}
