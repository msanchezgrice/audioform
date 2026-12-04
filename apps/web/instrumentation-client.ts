import posthog from "posthog-js";
import { rememberQaAttribution } from "./src/lib/qa-attribution";
import {
  dispatchAnalyticsEvent,
  filterRespondentAnalyticsEvent,
  searchAttributionFromUrl,
  telemetryAllowed,
  toGa4EventProperties,
} from "./src/lib/analytics-client";

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
const isRespondentRoute = () => window.location.pathname === "/respond" || window.location.pathname.startsWith("/respond/");
const analyticsEnabled = telemetryAllowed(
  navigator.doNotTrack,
  (window as Window & { doNotTrack?: string | null }).doNotTrack,
  (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl,
  (window as Window & { globalPrivacyControl?: boolean }).globalPrivacyControl,
) && !isRespondentRoute();
const qaStorage = (() => { try { return window.sessionStorage; } catch { return undefined; } })();
let qaAttribution = analyticsEnabled ? rememberQaAttribution(window.location.href, qaStorage) : {};
const currentQaAttribution = () => {
  qaAttribution = { ...qaAttribution, ...rememberQaAttribution(window.location.href, qaStorage) };
  return qaAttribution;
};
const ga4Capture = (event: string, properties: Record<string, string | number | boolean>) => {
  if (currentQaAttribution().qa_traffic) return;
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  gtag?.("event", event, { ...toGa4EventProperties(properties), ...currentQaAttribution(), site_id: "talkform.ai" });
};

if (analyticsEnabled && token) {
  posthog.init(token, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    ui_host: "https://us.posthog.com",
    defaults: "2026-05-30",
    autocapture: false,
    capture_exceptions: false,
    disable_session_recording: true,
    persistence: "memory",
    respect_dnt: true,
    before_send: (event) => filterRespondentAnalyticsEvent(
      event,
      window.location.pathname,
      (window as Window & { __talkformAnalyticsBlocked?: boolean }).__talkformAnalyticsBlocked === true,
      currentQaAttribution(),
    ),
    debug: process.env.NODE_ENV === "development",
  });
  posthog.register({ site_id: "talkform.ai", site_name: "Talkform", ...qaAttribution });

  const attribution = searchAttributionFromUrl(new URL(window.location.href), document.referrer);
  posthog.register({
    landing_path: attribution.landingPath,
    referrer_host: attribution.referrerHost,
    acquisition_source: attribution.source,
    acquisition_medium: attribution.medium,
    acquisition_campaign: attribution.campaign,
  });
  if (attribution.source) {
    posthog.capture("search_landing", attribution);
    ga4Capture("search_landing", attribution);
  }

}

if (analyticsEnabled) {
  window.addEventListener("talkform:event", (event) => {
    if (isRespondentRoute()) return;
    const detail = (event as CustomEvent<unknown>).detail;
    const dispatched = dispatchAnalyticsEvent(detail, {
      posthog: token ? (name, properties) => posthog.capture(name, properties) : undefined,
      ga4: ga4Capture,
    });
    if (!dispatched || !detail || typeof detail !== "object") return;
    const safeDetail = detail as { event?: unknown; properties?: Record<string, unknown> };
    if (safeDetail.event !== "interview_completed") return;
    const properties = safeDetail.properties ?? {};
    void fetch("/api/analytics/interview-completion", {
      method: "POST",
      keepalive: true,
      headers: {
        "content-type": "application/json",
        ...(currentQaAttribution().qa_traffic ? { "x-portfolio-qa": "true" } : {}),
        ...(token ? { "x-posthog-distinct-id": posthog.get_distinct_id() } : {}),
        ...(token && posthog.get_session_id() ? { "x-posthog-session-id": posthog.get_session_id() } : {}),
      },
      body: JSON.stringify({
        mode: properties.mode,
        formId: properties.formId,
        captured: properties.captured,
        required: properties.required,
        percent: properties.percent,
      }),
    }).catch(() => undefined);
  });

  window.addEventListener("talkform:identify", (event) => {
    if (isRespondentRoute()) return;
    if (!token || !(event instanceof CustomEvent) || !event.detail || typeof event.detail !== "object") return;
    const userId = (event.detail as { userId?: unknown }).userId;
    if (typeof userId === "string" && /^user_[A-Za-z0-9]{8,}$/.test(userId)) {
      qaAttribution = { ...qaAttribution, ...rememberQaAttribution(window.location.href, qaStorage, userId) };
      if (qaAttribution.qa_traffic) {
        (window as Window & { __talkformQaTraffic?: boolean }).__talkformQaTraffic = true;
      }
      posthog.register(qaAttribution);
      posthog.identify(userId);
    }
  });
}
