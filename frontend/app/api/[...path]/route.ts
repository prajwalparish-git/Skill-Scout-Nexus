import { NextRequest, NextResponse } from "next/server";
import { ensurePythonServer } from "@/lib/python-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{ path: string[] }>;
};

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
  "expect",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
]);

const SKIP_RESPONSE_HEADERS = new Set([
  "transfer-encoding",
  "connection",
  "content-encoding",
  "keep-alive",
  "set-cookie",
]);

async function proxyHandler(req: NextRequest, { params }: Context): Promise<Response> {
  let origin: string;
  try {
    origin = await ensurePythonServer();
  } catch (err) {
    console.error("Python bridge startup failed:", err);
    return NextResponse.json({ detail: "Backend service unavailable." }, { status: 502 });
  }

  const { path } = await params;
  const encodedPath = path.map((segment) => encodeURIComponent(segment)).join("/");
  const targetUrl = `${origin}/api/${encodedPath}${req.nextUrl.search}`;

  const reqHeaders = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_REQUEST_HEADERS.has(key.toLowerCase())) {
      reqHeaders.set(key, value);
    }
  });
  reqHeaders.set("accept-encoding", "identity");

  const host = req.headers.get("host");
  if (host && !reqHeaders.has("x-forwarded-host")) {
    reqHeaders.set("x-forwarded-host", host);
  }
  const proto = req.nextUrl.protocol.replace(/:$/, "");
  if (proto && !reqHeaders.has("x-forwarded-proto")) {
    reqHeaders.set("x-forwarded-proto", proto);
  }
  const existingXff = req.headers.get("x-forwarded-for");
  if (existingXff) {
    reqHeaders.set("x-forwarded-for", existingXff);
  }

  let body: ArrayBuffer | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const buf = await req.arrayBuffer();
    if (buf.byteLength > 0) {
      body = buf;
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: req.method,
      headers: reqHeaders,
      body,
      redirect: "manual",
      signal: req.signal,
    });
  } catch (err) {
    if (req.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    console.error(`Upstream proxy error for ${req.method} ${targetUrl}:`, err);
    return NextResponse.json({ detail: "Backend service unavailable." }, { status: 502 });
  }

  const outHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!SKIP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      outHeaders.append(key, value);
    }
  });

  const setCookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
  if (setCookies.length > 0) {
    for (const cookie of setCookies) {
      outHeaders.append("set-cookie", cookie);
    }
  } else {
    const singleCookie = upstream.headers.get("set-cookie");
    if (singleCookie) {
      outHeaders.append("set-cookie", singleCookie);
    }
  }

  const contentType = upstream.headers.get("content-type") ?? "";
  if (contentType.toLowerCase().includes("text/event-stream")) {
    outHeaders.set("cache-control", "no-cache, no-transform");
    outHeaders.set("x-accel-buffering", "no");
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}

export async function GET(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}

export async function POST(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}

export async function PUT(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}

export async function PATCH(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}

export async function DELETE(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}

export async function OPTIONS(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}

export async function HEAD(req: NextRequest, context: Context) {
  return proxyHandler(req, context);
}
