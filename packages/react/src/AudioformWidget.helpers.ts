import {
  getCompletion,
  getCurrentPrompt,
  getInvalidFieldIds,
  getMissingFieldIds,
  getRespondentQuestion,
  getRespondentQuestionDetail,
  interpretFieldReply,
  sessionResultToMarkdown,
  type AudioformConfig,
  type AudioformField,
  type AudioformFieldMap,
  type AudioformSessionResult,
  type TranscriptEntry,
} from "@talkform/core";

export type PendingPromptQueueItem = {
  fieldId: string;
  label: string;
  title: string;
  detail: string;
  isActive: boolean;
};

export type VisualPromptState = {
  title: string;
  detail: string;
  fieldLabel: string | null;
};

export type LocalExportFormat = "json" | "markdown";

export type LocalExport = {
  filename: string;
  content: string;
  mimeType: string;
};

export type TypedAnswerResult =
  | { ok: true; value: AudioformFieldMap[string] }
  | { ok: false; error: string };

const DEFAULT_COMPANION_SUMMARY = "Your answers will build a quick recap here as you go.";

export function getLocalTextProgress(config: AudioformConfig, values: AudioformFieldMap) {
  const completion = getCompletion(config, values);
  return {
    completion,
    summary: `${completion.captured} of ${completion.required} required answers captured in text mode.`,
  };
}

export function shouldClearLocalDraft(
  updatedFieldId: string,
  activeFieldId: string | null,
  nextActiveFieldId: string | null,
) {
  return updatedFieldId === activeFieldId || nextActiveFieldId !== activeFieldId;
}

type RealtimeCleanupResources = {
  dataChannel: { close: () => void } | null;
  peerConnection: { close: () => void } | null;
  localStream: { getTracks: () => Array<{ stop: () => void }> } | null;
  audio: { pause: () => void; srcObject: unknown } | null;
};

export function teardownRealtimeResources(resources: RealtimeCleanupResources) {
  const safely = (cleanup: () => void) => {
    try {
      cleanup();
    } catch {
      // Cleanup is best-effort per resource; later resources must still stop.
    }
  };

  if (resources.dataChannel) safely(() => resources.dataChannel?.close());
  if (resources.peerConnection) safely(() => resources.peerConnection?.close());
  resources.localStream?.getTracks().forEach((track) => safely(() => track.stop()));
  if (resources.audio) {
    safely(() => resources.audio?.pause());
    resources.audio.srcObject = null;
  }
}

function startsWithYesNoOptions(field: AudioformField) {
  const values = (field.options ?? []).map((option) => option.value.toLowerCase());
  return values.length === 2 && values.includes("yes") && values.includes("no");
}

function lowercaseLabel(label: string) {
  if (!label) return "this";
  return label.charAt(0).toLowerCase() + label.slice(1);
}

function getFallbackVisualTitle(field: AudioformField) {
  const lowerLabel = lowercaseLabel(field.label);

  if (field.type === "text") {
    if (/name/i.test(field.label)) return "What should we call you?";
    if (/email/i.test(field.label)) return "What email should we use?";
    if (/company/i.test(field.label)) return "What company are you with?";
    return `Tell us your ${lowerLabel}.`;
  }

  if (field.type === "long_text") {
    return `Tell us about your ${lowerLabel}.`;
  }

  if (field.type === "single_select") {
    if (startsWithYesNoOptions(field)) {
      if (/follow[- ]?up/i.test(field.label)) return "Would you like a follow-up?";
      return `Would you like to share your ${lowerLabel}?`;
    }
    return `Which option fits your ${lowerLabel} best?`;
  }

  if (field.type === "multi_select") {
    return `Which ${lowerLabel} apply?`;
  }

  if (field.type === "rating") {
    return `How would you rate your ${lowerLabel}?`;
  }

  if (field.type === "number") {
    return `What number should we use for ${lowerLabel}?`;
  }

  if (field.type === "url") {
    return `Do you want to share your ${lowerLabel}?`;
  }

  return `Do you want to mention your ${lowerLabel}?`;
}

function getFallbackVisualDetail(field: AudioformField) {
  if (field.type === "long_text") {
    return "Answer in your own words. We'll capture the important details for you.";
  }

  if (field.type === "single_select") {
    return startsWithYesNoOptions(field)
      ? "Answer in your own words. We'll map it to yes or no."
      : "Say the option that fits best, in your own words.";
  }

  if (field.type === "multi_select") {
    return "You can mention more than one if more than one applies.";
  }

  if (field.type === "rating") {
    const min = field.validation?.min ?? 1;
    const max = field.validation?.max ?? 5;
    return `Say a number from ${min} to ${max}.`;
  }

  if (field.type === "url") {
    return "You can read it out loud or skip it if you'd rather not share it.";
  }

  if (field.type === "file_ref") {
    return "Mention it only if you want us to note it for later.";
  }

  return "Say it naturally and we'll fill it in for you.";
}

function getFieldVisualTitle(field: AudioformField) {
  return getRespondentQuestion(field) || getFallbackVisualTitle(field);
}

function getFieldVisualDetail(field: AudioformField) {
  return getRespondentQuestionDetail(field) || getFallbackVisualDetail(field);
}

export function coerceTypedAnswer(field: AudioformField, answer: string): TypedAnswerResult {
  return interpretFieldReply(field, answer);
}

export function getTranscriptResponses(transcript: TranscriptEntry[]) {
  return transcript.filter((entry) => entry.speaker === "user");
}

export function getPendingPromptQueue(config: AudioformConfig, values: AudioformFieldMap): PendingPromptQueueItem[] {
  const missingFieldIds = getMissingFieldIds(config, values);
  const activeFieldId = missingFieldIds[0] ?? null;

  return missingFieldIds
    .map((fieldId) => config.fields.find((field) => field.id === fieldId))
    .filter((field): field is AudioformConfig["fields"][number] => Boolean(field))
    .map((field) => ({
      fieldId: field.id,
      label: field.label,
      title: getFieldVisualTitle(field),
      detail: getFieldVisualDetail(field),
      isActive: field.id === activeFieldId,
    }));
}

export function getVisualPromptState(
  config: AudioformConfig,
  values: AudioformFieldMap,
  currentHostQuestion: string | null,
): VisualPromptState {
  const currentPrompt = getCurrentPrompt(config, values);
  const hostQuestion = currentHostQuestion?.trim();

  if (!currentPrompt) {
    return {
      title: hostQuestion || "Everything required is captured.",
      detail: "The form answers are ready to export.",
      fieldLabel: null,
    };
  }

  const currentField = config.fields.find((field) => field.id === currentPrompt.fieldId);

  return {
    title: hostQuestion || (currentField ? getFieldVisualTitle(currentField) : currentPrompt.title),
    detail: currentField ? getFieldVisualDetail(currentField) : currentPrompt.detail,
    fieldLabel: currentField?.label ?? null,
  };
}

export function getCompanionSummary(summary: string) {
  const trimmed = summary.trim();
  if (!trimmed) {
    return DEFAULT_COMPANION_SUMMARY;
  }

  const rewritten = trimmed
    .replace(/^The user\b/i, "You")
    .replace(/^The customer\b/i, "You")
    .replace(/^The candidate\b/i, "You")
    .replace(/^The lead\b/i, "You")
    .replace(/^The learner\b/i, "You");

  if (rewritten !== trimmed) {
    return rewritten
      .replace(/\btheir\b/gi, "your")
      .replace(/\bthem\b/gi, "you")
      .replace(/\bthey\b/gi, "you");
  }

  return trimmed;
}

export type VoiceFailureStage = "microphone" | "lease" | "control" | "sdp" | "connection" | "realtime";

export type VoiceFailureOutcome =
  | "permission_denied"
  | "no_microphone"
  | "microphone_busy"
  | "unsupported"
  | "quota_exhausted"
  | "unavailable"
  | "lease_conflict"
  | "lease_error"
  | "control_timeout"
  | "control_error"
  | "sdp_error"
  | "webrtc_failed"
  | "realtime_error";

export type VoiceFailureClassification = {
  outcome: VoiceFailureOutcome;
  retryable: boolean;
  fallbackRecommended: boolean;
};

type FailureLike = {
  name?: string;
  message?: string;
  status?: number;
  reason?: string;
};

export const MIC_DENIED_STORAGE_KEY = "talkform:mic-denied:v1";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readMicPermissionDenied(storage?: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(MIC_DENIED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeMicPermissionDenied(storage: StorageLike | null | undefined, denied: boolean): void {
  if (!storage) return;
  try {
    if (denied) storage.setItem(MIC_DENIED_STORAGE_KEY, "1");
    else storage.removeItem(MIC_DENIED_STORAGE_KEY);
  } catch {
    // Ignore storage access restrictions (private browsing / sandboxed iframes).
  }
}

export function classifyVoiceFailure(
  stage: VoiceFailureStage,
  error: unknown,
): VoiceFailureClassification {
  const details: FailureLike = error && typeof error === "object" ? (error as FailureLike) : {};
  const name = typeof details.name === "string" ? details.name : "";
  const message = typeof details.message === "string" ? details.message : "";
  const status = typeof details.status === "number" ? details.status : undefined;
  const reason = typeof details.reason === "string" ? details.reason : "";

  if (stage === "microphone") {
    if (name === "NotAllowedError" || name === "PermissionDeniedError" || /permission|denied/i.test(message)) {
      return { outcome: "permission_denied", retryable: false, fallbackRecommended: true };
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError" || /not found|no microphone/i.test(message)) {
      return { outcome: "no_microphone", retryable: false, fallbackRecommended: true };
    }
    if (name === "NotReadableError" || name === "AbortError") {
      return { outcome: "microphone_busy", retryable: true, fallbackRecommended: true };
    }
    return { outcome: "unsupported", retryable: false, fallbackRecommended: true };
  }

  if (stage === "lease") {
    if (status === 429 || /exhausted|quota|limit|allowance/i.test(`${reason} ${message}`)) {
      return { outcome: "quota_exhausted", retryable: false, fallbackRecommended: true };
    }
    if (status === 503 || status === 403 || /disabled|unavailable|voice_not_available/i.test(`${reason} ${message}`)) {
      return { outcome: "unavailable", retryable: false, fallbackRecommended: true };
    }
    return { outcome: "lease_error", retryable: true, fallbackRecommended: true };
  }

  if (stage === "control") {
    if (/could not connect|timed out|timeout/i.test(message)) {
      return { outcome: "control_timeout", retryable: true, fallbackRecommended: true };
    }
    return { outcome: "control_error", retryable: true, fallbackRecommended: true };
  }

  if (stage === "sdp") {
    if (status === 409) {
      return { outcome: "lease_conflict", retryable: true, fallbackRecommended: true };
    }
    if (status === 503) {
      return { outcome: "unavailable", retryable: false, fallbackRecommended: true };
    }
    return { outcome: "sdp_error", retryable: true, fallbackRecommended: true };
  }

  if (stage === "connection") {
    return { outcome: "webrtc_failed", retryable: true, fallbackRecommended: true };
  }

  return { outcome: "realtime_error", retryable: true, fallbackRecommended: true };
}

export function buildLocalExport(
  config: AudioformConfig,
  result: AudioformSessionResult,
  format: LocalExportFormat,
): LocalExport {
  const invalidLabels = getInvalidFieldIds(config, result.fields)
    .map((fieldId) => config.fields.find((field) => field.id === fieldId)?.label ?? fieldId);
  if (invalidLabels.length) {
    throw new Error(`Correct invalid answers before exporting: ${invalidLabels.join(", ")}.`);
  }

  if (format === "markdown") {
    return {
      filename: `${result.formId}-${result.sessionId}.md`,
      content: sessionResultToMarkdown(config, result),
      mimeType: "text/markdown;charset=utf-8",
    };
  }

  return {
    filename: `${result.formId}-${result.sessionId}.json`,
    content: JSON.stringify(result, null, 2),
    mimeType: "application/json;charset=utf-8",
  };
}
