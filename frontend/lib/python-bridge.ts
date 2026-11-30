import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

export type BridgeStatus = {
  mode: "external" | "managed";
  status: "external" | "idle" | "starting" | "ready" | "error";
  origin: string | null;
  pid: number | null;
  lastError: string | null;
};

type BridgeState = {
  proc: ChildProcess | null;
  port: number | null;
  origin: string | null;
  startPromise: Promise<string> | null;
  lastError: string | null;
  shuttingDown: boolean;
  hooksRegistered: boolean;
  stderrTail: string[];
};

const STARTUP_TIMEOUT_MS = 25_000;
const HEALTH_POLL_INTERVAL_MS = 150;
const MAX_STDERR_LINES = 40;

const globalForBridge = globalThis as typeof globalThis & {
  __ssnPythonBridge?: BridgeState;
};

function getState(): BridgeState {
  if (!globalForBridge.__ssnPythonBridge) {
    globalForBridge.__ssnPythonBridge = {
      proc: null,
      port: null,
      origin: null,
      startPromise: null,
      lastError: null,
      shuttingDown: false,
      hooksRegistered: false,
      stderrTail: [],
    };
  }
  return globalForBridge.__ssnPythonBridge;
}

function getExternalOrigin(): string | null {
  const raw = (process.env.EXTERNAL_API_ORIGIN || process.env.API_ORIGIN)?.trim();
  return raw ? raw.replace(/\/+$/, "") : null;
}

function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "server.py"))) {
    return cwd;
  }
  const parent = path.resolve(cwd, "..");
  if (fs.existsSync(path.join(parent, "server.py"))) {
    return parent;
  }
  throw new Error(`Could not locate server.py from working directory ${cwd}.`);
}

function resolvePythonExecutable(repoRoot: string): string {
  const envExe = process.env.PYTHON_EXECUTABLE?.trim();
  if (envExe) {
    return envExe;
  }
  const winVenv = path.join(repoRoot, ".venv", "Scripts", "python.exe");
  if (fs.existsSync(winVenv)) {
    return winVenv;
  }
  const unixVenv = path.join(repoRoot, ".venv", "bin", "python");
  if (fs.existsSync(unixVenv)) {
    return unixVenv;
  }
  return process.platform === "win32" ? "python" : "python3";
}

async function allocatePort(): Promise<number> {
  const configured = process.env.PYTHON_BRIDGE_PORT?.trim();
  if (configured) {
    const port = Number(configured);
    if (Number.isInteger(port) && port > 0 && port < 65536) {
      return port;
    }
    throw new Error(`Invalid PYTHON_BRIDGE_PORT: ${configured}`);
  }

  return new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => {
        if (err) {
          reject(err);
        } else if (!port) {
          reject(new Error("Failed to allocate an ephemeral loopback port."));
        } else {
          resolve(port);
        }
      });
    });
  });
}

function terminateChild(state: BridgeState): void {
  state.shuttingDown = true;
  const proc = state.proc;
  if (!proc) return;
  try {
    if (proc.exitCode === null && !proc.killed) {
      proc.kill("SIGTERM");
    }
  } catch {
    try {
      proc.kill();
    } catch {
      // Ignore errors during process teardown
    }
  }
  state.proc = null;
  state.port = null;
  state.origin = null;
}

function registerShutdownHooks(state: BridgeState): void {
  if (state.hooksRegistered) return;
  state.hooksRegistered = true;

  const cleanup = () => {
    terminateChild(state);
  };

  process.once("exit", cleanup);
  process.once("SIGINT", cleanup);
  process.once("SIGTERM", cleanup);
  if (process.platform === "win32") {
    process.once("SIGBREAK", cleanup);
  }
}

function appendStderrLines(state: BridgeState, chunk: Buffer | string): void {
  const lines = chunk
    .toString("utf8")
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return;
  state.stderrTail.push(...lines);
  if (state.stderrTail.length > MAX_STDERR_LINES) {
    state.stderrTail.splice(0, state.stderrTail.length - MAX_STDERR_LINES);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealth(
  origin: string,
  proc: ChildProcess,
  state: BridgeState,
): Promise<void> {
  let spawnFailure: Error | null = null;
  let exitedEarly = false;

  const onError = (err: Error) => {
    spawnFailure = err;
  };
  const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
    exitedEarly = true;
    const tail = state.stderrTail.slice(-10).join("\n");
    spawnFailure = new Error(
      `Python backend exited before becoming ready (code=${code}, signal=${signal}).${tail ? `\n${tail}` : ""}`,
    );
  };

  proc.once("error", onError);
  proc.once("exit", onExit);

  try {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (spawnFailure) throw spawnFailure;
      if (exitedEarly || proc.exitCode !== null) {
        throw spawnFailure ?? new Error("Python backend exited unexpectedly during startup.");
      }

      try {
        const res = await fetch(`${origin}/api/health`, {
          method: "GET",
          signal: AbortSignal.timeout(1000),
        });
        if (res.ok) {
          return;
        }
      } catch {
        // Still starting up; retry after short sleep
      }

      await delay(HEALTH_POLL_INTERVAL_MS);
    }

    const tail = state.stderrTail.slice(-10).join("\n");
    throw new Error(
      `Timed out waiting ${STARTUP_TIMEOUT_MS}ms for Python backend at ${origin}.${tail ? `\n${tail}` : ""}`,
    );
  } finally {
    proc.removeListener("error", onError);
    proc.removeListener("exit", onExit);
  }
}

async function startPythonServer(state: BridgeState): Promise<string> {
  registerShutdownHooks(state);
  state.shuttingDown = false;
  state.lastError = null;
  state.stderrTail = [];

  const repoRoot = resolveRepoRoot();
  const pythonExe = resolvePythonExecutable(repoRoot);
  const venvDir = path.join(repoRoot, ".venv");
  const venvScripts = path.join(venvDir, process.platform === "win32" ? "Scripts" : "bin");
  const pathSep = process.platform === "win32" ? ";" : ":";
  const port = await allocatePort();
  const origin = `http://127.0.0.1:${port}`;

  const proc = spawn(
    /*turbopackIgnore: true*/ pythonExe,
    ["-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", String(port), "--log-level", "warning"],
    {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PYTHONUNBUFFERED: "1",
        VIRTUAL_ENV: venvDir,
        PATH: `${venvScripts}${pathSep}${process.env.PATH || ""}`,
      },
      windowsHide: true,
    },
  );

  state.proc = proc;
  state.port = port;

  proc.stdout?.on("data", (chunk: Buffer) => {
    appendStderrLines(state, chunk);
  });
  proc.stderr?.on("data", (chunk: Buffer) => {
    appendStderrLines(state, chunk);
  });

  try {
    await waitForHealth(origin, proc, state);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    state.lastError = message;
    try {
      if (proc.exitCode === null && !proc.killed) {
        proc.kill();
      }
    } catch {
      // Ignore kill errors
    }
    if (state.proc === proc) {
      state.proc = null;
      state.port = null;
      state.origin = null;
    }
    throw err;
  }

  state.origin = origin;
  state.lastError = null;

  proc.once("exit", (code, signal) => {
    if (state.proc === proc) {
      state.proc = null;
      state.port = null;
      state.origin = null;
      if (!state.shuttingDown) {
        state.lastError = `Python backend exited unexpectedly (code=${code}, signal=${signal}).`;
      }
    }
  });

  return origin;
}

export function getBridgeStatus(): BridgeStatus {
  const externalOrigin = getExternalOrigin();
  if (externalOrigin) {
    return {
      mode: "external",
      status: "external",
      origin: externalOrigin,
      pid: null,
      lastError: null,
    };
  }

  const state = globalForBridge.__ssnPythonBridge;
  if (!state) {
    return {
      mode: "managed",
      status: "idle",
      origin: null,
      pid: null,
      lastError: null,
    };
  }

  if (state.proc && state.proc.exitCode === null && state.origin) {
    return {
      mode: "managed",
      status: "ready",
      origin: state.origin,
      pid: state.proc.pid ?? null,
      lastError: null,
    };
  }

  if (state.startPromise) {
    return {
      mode: "managed",
      status: "starting",
      origin: null,
      pid: state.proc?.pid ?? null,
      lastError: state.lastError,
    };
  }

  if (state.lastError) {
    return {
      mode: "managed",
      status: "error",
      origin: null,
      pid: null,
      lastError: state.lastError,
    };
  }

  return {
    mode: "managed",
    status: "idle",
    origin: null,
    pid: null,
    lastError: null,
  };
}

export async function ensurePythonServer(): Promise<string> {
  const externalOrigin = getExternalOrigin();
  if (externalOrigin) {
    return externalOrigin;
  }

  const state = getState();
  if (state.proc && state.proc.exitCode === null && state.origin) {
    return state.origin;
  }

  if (state.startPromise) {
    return state.startPromise;
  }

  state.startPromise = startPythonServer(state).finally(() => {
    state.startPromise = null;
  });

  return state.startPromise;
}
