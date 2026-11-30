import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";

export type Tier = 1 | 2 | 3 | 4;

export type FeatureId =
  | "F1"
  | "F2"
  | "F3"
  | "F4"
  | "F5"
  | "F6"
  | "F7"
  | "F8"
  | "F9"
  | "F10"
  | "F11"
  | "F12"
  | "F13"
  | "F14"
  | "F15";

export const ALL_FEATURES: readonly FeatureId[] = [
  "F1",
  "F2",
  "F3",
  "F4",
  "F5",
  "F6",
  "F7",
  "F8",
  "F9",
  "F10",
  "F11",
  "F12",
  "F13",
  "F14",
  "F15",
] as const;

export function formatTestName(tier: Tier, feature: FeatureId, title: string): string {
  return `[T${tier}][${feature}] ${title}`;
}

export function tierIt(
  tier: Tier,
  feature: FeatureId,
  title: string,
  fn: (t: TestContext) => Promise<void> | void,
): void {
  it(formatTestName(tier, feature, title), fn);
}

export function featureDescribe(feature: FeatureId, title: string, fn: () => void): void {
  describe(`[${feature}] ${title}`, fn);
}

export function assertJsonDetail(
  res: { status: number; json: unknown; rawText?: string },
  expectedStatuses: number | readonly number[],
  detailPattern?: RegExp,
): string {
  const allowed = Array.isArray(expectedStatuses) ? expectedStatuses : [expectedStatuses];
  assert.ok(
    allowed.includes(res.status),
    `Expected HTTP status in [${allowed.join(", ")}], got ${res.status}. Body: ${res.rawText ?? JSON.stringify(res.json)}`,
  );
  const record = res.json as { detail?: unknown } | null;
  const detail = typeof record?.detail === "string" ? record.detail : JSON.stringify(res.json);
  assert.ok(detail && detail.length > 0, `Expected non-empty error detail in JSON: ${JSON.stringify(res.json)}`);
  if (detailPattern) {
    assert.match(detail, detailPattern, `Detail "${detail}" did not match ${detailPattern}`);
  }
  return detail;
}
