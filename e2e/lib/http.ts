import { DEFAULT_TIMEOUT_MS, resolveBaseUrl } from "./config.ts";

export interface StoredCookie {
  name: string;
  value: string;
  path: string;
  httpOnly: boolean;
  sameSite?: string;
  maxAge?: number;
  expires?: number;
}

export interface HttpResponse<T = unknown> {
  status: number;
  ok: boolean;
  headers: Headers;
  location: string | null;
  rawText: string;
  json: T | null;
  cookiesAdded: StoredCookie[];
}

export interface SseEvent {
  event: string;
  data: unknown;
  rawData: string;
}

function parseSetCookieLine(rawLine: string): { deleted: boolean; cookie: StoredCookie } | null {
  const parts = rawLine.split(";").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const firstEq = parts[0].indexOf("=");
  if (firstEq <= 0) return null;

  const name = parts[0].slice(0, firstEq).trim();
  const value = parts[0].slice(firstEq + 1).trim();
  let cookiePath = "/";
  let httpOnly = false;
  let sameSite: string | undefined;
  let maxAge: number | undefined;
  let expires: number | undefined;

  for (const attr of parts.slice(1)) {
    const eq = attr.indexOf("=");
    const key = (eq === -1 ? attr : attr.slice(0, eq)).trim().toLowerCase();
    const val = eq === -1 ? "" : attr.slice(eq + 1).trim();
    if (key === "path" && val) {
      cookiePath = val;
    } else if (key === "httponly") {
      httpOnly = true;
    } else if (key === "samesite" && val) {
      sameSite = val;
    } else if (key === "max-age") {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isNaN(parsed)) maxAge = parsed;
    } else if (key === "expires" && val) {
      const ms = Date.parse(val);
      if (!Number.isNaN(ms)) expires = ms;
    }
  }

  const deleted =
    (maxAge !== undefined && maxAge <= 0) ||
    (expires !== undefined && expires <= Date.now()) ||
    value === '""' ||
    value === "";

  return {
    deleted,
    cookie: {
      name,
      value,
      path: cookiePath,
      httpOnly,
      sameSite,
      maxAge,
      expires,
    },
  };
}

export class CookieJar {
  private readonly store = new Map<string, StoredCookie>();

  applySetCookieHeaders(lines: readonly string[]): StoredCookie[] {
    const applied: StoredCookie[] = [];
    for (const line of lines) {
      const parsed = parseSetCookieLine(line);
      if (!parsed) continue;
      if (parsed.deleted) {
        this.store.delete(parsed.cookie.name);
      } else {
        this.store.set(parsed.cookie.name, parsed.cookie);
        applied.push(parsed.cookie);
      }
    }
    return applied;
  }

  applyResponse(res: Response): StoredCookie[] {
    const headersWithGetSetCookie = res.headers as Headers & { getSetCookie?: () => string[] };
    const lines =
      typeof headersWithGetSetCookie.getSetCookie === "function"
        ? headersWithGetSetCookie.getSetCookie()
        : [];
    if (lines.length > 0) {
      return this.applySetCookieHeaders(lines);
    }
    const single = res.headers.get("set-cookie");
    return single ? this.applySetCookieHeaders([single]) : [];
  }

  set(name: string, value: string, opts?: Partial<Omit<StoredCookie, "name" | "value">>): void {
    this.store.set(name, {
      name,
      value,
      path: opts?.path ?? "/",
      httpOnly: opts?.httpOnly ?? false,
      sameSite: opts?.sameSite,
      maxAge: opts?.maxAge,
      expires: opts?.expires,
    });
  }

  get(name: string): StoredCookie | undefined {
    const found = this.store.get(name);
    if (!found) return undefined;
    if (found.expires !== undefined && found.expires <= Date.now()) {
      this.store.delete(name);
      return undefined;
    }
    return found;
  }

  has(name: string): boolean {
    return this.get(name) !== undefined;
  }

  delete(name: string): boolean {
    return this.store.delete(name);
  }

  clear(): void {
    this.store.clear();
  }

  entries(): StoredCookie[] {
    return [...this.store.values()];
  }

  headerString(requestPath = "/"): string {
    const cleanPath = requestPath.split("?")[0] || "/";
    const pairs: string[] = [];
    for (const cookie of this.store.values()) {
      if (cookie.expires !== undefined && cookie.expires <= Date.now()) {
        this.store.delete(cookie.name);
        continue;
      }
      if (cleanPath.startsWith(cookie.path) || cookie.path === "/") {
        pairs.push(`${cookie.name}=${cookie.value}`);
      }
    }
    return pairs.join("; ");
  }
}

export interface ClientOptions {
  baseUrl?: string;
  jar?: CookieJar;
  timeoutMs?: number;
}

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  followRedirects?: boolean;
  maxRedirects?: number;
}

function tryParseJson<T>(text: string): T | null {
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export class E2EClient {
  readonly baseUrl: string;
  readonly jar: CookieJar;
  readonly defaultTimeoutMs: number;

  constructor(opts: ClientOptions = {}) {
    this.baseUrl = opts.baseUrl ? opts.baseUrl.replace(/\/+$/, "") : resolveBaseUrl();
    this.jar = opts.jar ?? new CookieJar();
    this.defaultTimeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  cloneFresh(): E2EClient {
    return new E2EClient({
      baseUrl: this.baseUrl,
      jar: new CookieJar(),
      timeoutMs: this.defaultTimeoutMs,
    });
  }

  private resolveUrl(target: string): URL {
    return new URL(target, `${this.baseUrl}/`);
  }

  async request(target: string, opts: RequestOptions = {}): Promise<{ response: Response; cookiesAdded: StoredCookie[] }> {
    const follow = opts.followRedirects ?? true;
    const maxRedirects = opts.maxRedirects ?? 10;
    const timeoutMs = opts.timeoutMs ?? this.defaultTimeoutMs;
    const cookiesAdded: StoredCookie[] = [];

    let currentUrl = this.resolveUrl(target);
    let currentMethod = (opts.method ?? "GET").toUpperCase();
    let currentBody = opts.body;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      for (let hop = 0; hop <= maxRedirects; hop += 1) {
        const headers = new Headers(opts.headers);
        const cookieHeader = this.jar.headerString(currentUrl.pathname);
        if (cookieHeader && !headers.has("cookie")) {
          headers.set("cookie", cookieHeader);
        }

        const res = await fetch(currentUrl, {
          ...opts,
          method: currentMethod,
          body: currentBody,
          headers,
          redirect: "manual",
          signal: opts.signal ?? controller.signal,
        });

        cookiesAdded.push(...this.jar.applyResponse(res));

        const location = res.headers.get("location");
        const isRedirect = res.status >= 300 && res.status < 400 && location !== null;
        if (!follow || !isRedirect || hop === maxRedirects) {
          return { response: res, cookiesAdded };
        }

        const nextUrl = new URL(location, currentUrl);
        if (nextUrl.origin !== this.resolveUrl("/").origin) {
          // Do not leak session cookies across external origins; return redirect as-is.
          return { response: res, cookiesAdded };
        }

        if (res.status === 301 || res.status === 302 || res.status === 303) {
          currentMethod = "GET";
          currentBody = undefined;
        }
        currentUrl = nextUrl;
      }

      throw new Error(`Exceeded maximum redirects (${maxRedirects}) for ${target}`);
    } finally {
      clearTimeout(timer);
    }
  }

  async getRaw(path: string, opts: RequestOptions = {}): Promise<HttpResponse<string>> {
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: opts.method ?? "GET",
      followRedirects: false,
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: tryParseJson<string>(rawText),
      cookiesAdded,
    };
  }

  async getHtml(path: string, opts: RequestOptions = {}): Promise<HttpResponse<string>> {
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: "GET",
      followRedirects: opts.followRedirects ?? true,
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: null,
      cookiesAdded,
    };
  }

  async getJson<T = unknown>(path: string, opts: RequestOptions = {}): Promise<HttpResponse<T>> {
    const headers = new Headers(opts.headers);
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: "GET",
      headers,
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: tryParseJson<T>(rawText),
      cookiesAdded,
    };
  }

  async postJson<T = unknown>(path: string, body: unknown, opts: RequestOptions = {}): Promise<HttpResponse<T>> {
    const headers = new Headers(opts.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: tryParseJson<T>(rawText),
      cookiesAdded,
    };
  }

  async putJson<T = unknown>(path: string, body: unknown, opts: RequestOptions = {}): Promise<HttpResponse<T>> {
    const headers = new Headers(opts.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: "PUT",
      headers,
      body: JSON.stringify(body),
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: tryParseJson<T>(rawText),
      cookiesAdded,
    };
  }

  async deleteJson<T = unknown>(path: string, body?: unknown, opts: RequestOptions = {}): Promise<HttpResponse<T>> {
    const headers = new Headers(opts.headers);
    if (body !== undefined && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: "DELETE",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: tryParseJson<T>(rawText),
      cookiesAdded,
    };
  }

  async postForm<T = unknown>(path: string, form: FormData, opts: RequestOptions = {}): Promise<HttpResponse<T>> {
    const headers = new Headers(opts.headers);
    headers.delete("content-type");
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const { response, cookiesAdded } = await this.request(path, {
      ...opts,
      method: "POST",
      headers,
      body: form,
    });
    const rawText = await response.text();
    return {
      status: response.status,
      ok: response.ok,
      headers: response.headers,
      location: response.headers.get("location"),
      rawText,
      json: tryParseJson<T>(rawText),
      cookiesAdded,
    };
  }

  async postSse(
    path: string,
    body: unknown,
    opts: RequestOptions = {},
  ): Promise<{ status: number; headers: Headers; events: SseEvent[] }> {
    const headers = new Headers(opts.headers);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    const { response } = await this.request(path, {
      ...opts,
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

    const rawText = await response.text();
    const events: SseEvent[] = [];
    for (const block of rawText.split(/\r?\n\r?\n/)) {
      if (!block.trim()) continue;
      let eventName = "message";
      const dataLines: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
      }
      if (dataLines.length === 0) continue;
      const rawData = dataLines.join("\n");
      events.push({
        event: eventName,
        rawData,
        data: tryParseJson(rawData) ?? rawData,
      });
    }

    return {
      status: response.status,
      headers: response.headers,
      events,
    };
  }
}
