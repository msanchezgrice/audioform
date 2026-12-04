import type { CaptureResult } from "posthog-js";
import { qaAttributionFromUrl, type QaAttribution } from "./qa-attribution";

const ALLOWED_EVENTS = new Set([
  "checkout_failed",
  "checkout_started",
  "conversion_clicked",
  "first_answer_captured",
  "handoff_completed",
  "handoff_created",
  "handoff_opened",
  "handoff_result_retrieved",
  "import_failed",
  "import_started",
  "import_succeeded",
  "interview_completed",
  "interview_mode_selected",
  "interview_progressed",
  "interview_started",
  "microphone_permission",
  "preview_launched",
  "pricing_plan_selected",
  "result_exported",
  "session_connected",
  "session_failed",
  "signup_started",
  "signup_completed",
  "template_selected",
  "view_mode_selected",
  "landing_demo_use_case_selected",
  "marketing_video_completed",
  "marketing_video_played",
  "marketing_video_progress",
  "pilot_form_started",
  "pilot_request_submitted",
]);

const ALLOWED_PROPERTY_KEYS = new Set([
  "mode",
  "formId",
  "templateId",
  "useCaseId",
  "view",
  "outcome",
  "stage",
  "source",
  "fieldType",
  "captured",
  "required",
  "percent",
  "format",
  "destination",
  "plan",
  "video_id",
  "milestone",
]);

type SafeValue = string | number | boolean;
type AnalyticsSink = (event: string, properties: Record<string, SafeValue>) => void;

export function telemetryAllowed(
  navigatorDoNotTrack: string | null | undefined,
  windowDoNotTrack: string | null | undefined,
  navigatorGlobalPrivacyControl: boolean | null | undefined = false,
  windowGlobalPrivacyControl: boolean | null | undefined = false,
) {
  return navigatorDoNotTrack !== "1" &&
    windowDoNotTrack !== "1" &&
    navigatorGlobalPrivacyControl !== true &&
    windowGlobalPrivacyControl !== true;
}

function isRespondentPath(pathname: string) {
  return pathname === "/respond" || pathname.startsWith("/respond/");
}

function scrubUrlProperty(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const parsed = new URL(value, "https://talkform.ai");
    if (isRespondentPath(parsed.pathname) || parsed.hash || parsed.searchParams.has("token")) return null;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return /\/respond(?:\/|$)|#token(?:=|&|$)|[?&]token=/i.test(value) ? null : value;
  }
}

/** Drop SDK-generated events on respondent pages and remove bearer-bearing URL properties. */
export function filterRespondentAnalyticsEvent(event: CaptureResult | null, pathname: string, blocked: boolean, qa: QaAttribution = {}) {
  if (!event || blocked || isRespondentPath(pathname)) return null;
  const properties: Record<string, unknown> = { ...event.properties, ...qaAttributionFromUrl(String(event.properties.$current_url ?? "")), ...qa };
  for (const [key, value] of Object.entries(properties)) {
    if (!/(?:url|referrer|referer|path)/i.test(key)) continue;
    const scrubbed = scrubUrlProperty(value);
    if (scrubbed === null) delete properties[key];
    else properties[key] = scrubbed;
  }
  return { ...event, properties };
}

export function analyticsEventFromCustomEvent(value: unknown): {
  event: string;
  properties: Record<string, SafeValue>;
} | null {
  if (!value || typeof value !== "object") return null;
  const detail = value as { event?: unknown; properties?: unknown };
  if (typeof detail.event !== "string" || !ALLOWED_EVENTS.has(detail.event)) return null;
  if (!detail.properties || typeof detail.properties !== "object" || Array.isArray(detail.properties)) return null;

  const properties = Object.fromEntries(
    Object.entries(detail.properties).filter(
      ([key, item]) =>
        ALLOWED_PROPERTY_KEYS.has(key) &&
        (typeof item === "string" || typeof item === "number" || typeof item === "boolean"),
    ),
  ) as Record<string, SafeValue>;

  return { event: detail.event, properties };
}

const GA4_RESERVED_ATTRIBUTION_KEY_MAP: Record<string, string> = {
  source: "event_source",
  medium: "event_medium",
  campaign: "event_campaign",
};

/**
 * Remap GA4-reserved traffic acquisition keys (`source`, `medium`, `campaign`)
 * on custom events so product events (e.g. `source: "voice"`) never overwrite
 * the session's real GA4 traffic attribution.
 */
export function toGa4EventProperties(
  properties: Record<string, SafeValue>,
): Record<string, SafeValue> {
  const mapped: Record<string, SafeValue> = {};
  for (const [key, value] of Object.entries(properties)) {
    const gaKey = GA4_RESERVED_ATTRIBUTION_KEY_MAP[key] ?? key;
    mapped[gaKey] = value;
  }
  return mapped;
}

export function dispatchAnalyticsEvent(
  value: unknown,
  sinks: { posthog?: AnalyticsSink; ga4?: AnalyticsSink },
) {
  const safeEvent = analyticsEventFromCustomEvent(value);
  if (!safeEvent) return false;
  sinks.posthog?.(safeEvent.event, safeEvent.properties);
  sinks.ga4?.(safeEvent.event, toGa4EventProperties(safeEvent.properties));
  return true;
}

export function searchAttributionFromUrl(url: URL, referrer: string) {
  const referrerHost = (() => {
    try {
      return referrer ? new URL(referrer).hostname : "";
    } catch {
      return "";
    }
  })();
  const source = url.searchParams.get("utm_source")?.slice(0, 80) ||
    (referrerHost.includes("google.") ? "google" :
      referrerHost.includes("bing.") ? "bing" :
        referrerHost.includes("duckduckgo.") ? "duckduckgo" : "");
  const medium = url.searchParams.get("utm_medium")?.slice(0, 80) || (source ? "organic" : "");
  const campaign = url.searchParams.get("utm_campaign")?.slice(0, 120) || "";

  return {
    landingPath: url.pathname,
    referrerHost,
    source,
    medium,
    campaign,
  };
}
