import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyValues,
  createTranscriptEntry,
  mergeRealtimeUpdate,
  toSessionResult,
  type AudioformConfig,
} from "@talkform/core";
import {
  buildLocalExport,
  classifyVoiceFailure,
  getCompanionSummary,
  getPendingPromptQueue,
  getTranscriptResponses,
  getVisualPromptState,
  readMicPermissionDenied,
  writeMicPermissionDenied,
} from "./AudioformWidget.helpers";

const TEST_CONFIG = {
  id: "support-intake",
  title: "Support intake",
  fields: [
    {
      id: "name",
      label: "Name",
      type: "text",
      required: true,
      promptTitle: "Get the customer's name",
      promptDetail: "Ask for their full name before anything else.",
      visualTitle: "What should we call you?",
      visualDetail: "Say your name out loud and we'll fill it in for you.",
    },
    {
      id: "issueType",
      label: "Issue type",
      type: "single_select",
      required: true,
      promptTitle: "Classify the problem",
      promptDetail: "Ask what kind of issue they need help with.",
      visualTitle: "What kind of issue is this?",
      visualDetail: "Choose the option that fits best by saying it out loud.",
      options: [
        { value: "billing", label: "Billing" },
        { value: "technical", label: "Technical" },
      ],
    },
    {
      id: "notes",
      label: "Extra context",
      type: "long_text",
      required: false,
      promptTitle: "Capture any extra context",
      promptDetail: "Collect additional notes if they volunteer them.",
      visualTitle: "Anything else we should know?",
      visualDetail: "Add any extra detail you want us to capture.",
    },
  ],
} as AudioformConfig;

test("getTranscriptResponses keeps only user transcript entries", () => {
  const transcript = [
    createTranscriptEntry("assistant", "What should I call you?"),
    createTranscriptEntry("user", "Miguel"),
    createTranscriptEntry("system", "Call connected"),
    createTranscriptEntry("user", "It is a billing issue."),
  ];

  assert.deepEqual(
    getTranscriptResponses(transcript).map((entry) => entry.text),
    ["Miguel", "It is a billing issue."],
  );
});

test("getPendingPromptQueue keeps required questions in order and removes completed ones", () => {
  const emptyValues = createEmptyValues(TEST_CONFIG);

  assert.deepEqual(
    getPendingPromptQueue(TEST_CONFIG, emptyValues).map((entry) => ({
      fieldId: entry.fieldId,
      isActive: entry.isActive,
      title: entry.title,
      detail: entry.detail,
    })),
    [
      {
        fieldId: "name",
        isActive: true,
        title: "What should we call you?",
        detail: "Say your name out loud and we'll fill it in for you.",
      },
      {
        fieldId: "issueType",
        isActive: false,
        title: "What kind of issue is this?",
        detail: "Choose the option that fits best by saying it out loud.",
      },
    ],
  );

  const valuesAfterName = mergeRealtimeUpdate(TEST_CONFIG, emptyValues, {
    values: { name: "Miguel" },
    needsFollowup: [],
  });

  assert.deepEqual(
    getPendingPromptQueue(TEST_CONFIG, valuesAfterName).map((entry) => ({
      fieldId: entry.fieldId,
      isActive: entry.isActive,
    })),
    [{ fieldId: "issueType", isActive: true }],
  );
});

test("getPendingPromptQueue prefers promptTitle when visualTitle only copies the field label", () => {
  const labeled = {
    ...TEST_CONFIG,
    fields: [
      {
        ...TEST_CONFIG.fields[0],
        label: "What they liked",
        promptTitle: "What did you like most?",
        visualTitle: "What they liked",
      },
      TEST_CONFIG.fields[1],
      TEST_CONFIG.fields[2],
    ],
  } as AudioformConfig;

  assert.equal(
    getPendingPromptQueue(labeled, createEmptyValues(labeled))[0]?.title,
    "What did you like most?",
  );
});

test("getVisualPromptState prefers the actual host question when available", () => {
  const state = getVisualPromptState(
    TEST_CONFIG,
    createEmptyValues(TEST_CONFIG),
    "What type of issue are you running into right now?",
  );

  assert.equal(state.title, "What type of issue are you running into right now?");
  assert.equal(state.detail, "Say your name out loud and we'll fill it in for you.");
});

test("getCompanionSummary rewrites agent-style summaries into end-user copy", () => {
  assert.equal(
    getCompanionSummary("The user rated their overall satisfaction with onboarding as 5."),
    "You rated your overall satisfaction with onboarding as 5.",
  );
  assert.equal(
    getCompanionSummary(""),
    "Your answers will build a quick recap here as you go.",
  );
});

test("buildLocalExport returns local json and markdown documents", () => {
  const values = mergeRealtimeUpdate(TEST_CONFIG, createEmptyValues(TEST_CONFIG), {
    values: {
      name: "Miguel",
      issueType: "billing",
      notes: "Refund still missing",
    },
    needsFollowup: [],
    summary: "Miguel needs help with a billing refund.",
  });
  const result = toSessionResult(TEST_CONFIG, {
    sessionId: "session_local123",
    formId: TEST_CONFIG.id,
    status: "completed",
    values,
    summary: "Miguel needs help with a billing refund.",
    transcript: [createTranscriptEntry("user", "Refund still missing")],
    currentPromptFieldId: null,
    createdAt: "2026-03-10T12:00:00.000Z",
    updatedAt: "2026-03-10T12:05:00.000Z",
    model: "gpt-realtime",
    voice: "marin",
  });

  const jsonExport = buildLocalExport(TEST_CONFIG, result, "json");
  const markdownExport = buildLocalExport(TEST_CONFIG, result, "markdown");

  assert.equal(jsonExport.filename, "support-intake-session_local123.json");
  assert.equal(markdownExport.filename, "support-intake-session_local123.md");
  assert.equal(JSON.parse(jsonExport.content).summary, "Miguel needs help with a billing refund.");
  assert.match(markdownExport.content, /# Support intake/);
  assert.match(markdownExport.content, /Session: session_local123/);
});

test("coerceTypedAnswer supports a local text-only interview without Realtime", async () => {
  const helpers = await import("./AudioformWidget.helpers");
  const coerceTypedAnswer = (
    helpers as unknown as {
      coerceTypedAnswer?: (
        field: AudioformConfig["fields"][number],
        answer: string,
      ) => { ok: boolean; value?: string | number | string[] | null; error?: string };
    }
  ).coerceTypedAnswer;

  assert.equal(typeof coerceTypedAnswer, "function", "expected a local typed-answer coercion helper");
  if (!coerceTypedAnswer) return;

  assert.deepEqual(coerceTypedAnswer(TEST_CONFIG.fields[0], "  Miguel  "), {
    ok: true,
    value: "Miguel",
  });
  assert.deepEqual(coerceTypedAnswer(TEST_CONFIG.fields[1], "Technical"), {
    ok: true,
    value: "technical",
  });
  assert.match(coerceTypedAnswer(TEST_CONFIG.fields[1], "something else").error ?? "", /Billing.*Technical/i);
  assert.deepEqual(
    coerceTypedAnswer(
      {
        id: "follow_up",
        label: "Follow-up",
        type: "single_select",
        required: true,
        promptTitle: "Follow-up",
        promptDetail: "Ask yes or no",
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ],
      },
      "yeah",
    ),
    { ok: true, value: "yes" },
  );
});

test("coerceTypedAnswer validates email-like, URL, numeric, and multi-select fields", async () => {
  const helpers = await import("./AudioformWidget.helpers");
  const coerceTypedAnswer = (
    helpers as unknown as {
      coerceTypedAnswer?: (
        field: AudioformConfig["fields"][number],
        answer: string,
      ) => { ok: boolean; value?: string | number | string[] | null; error?: string };
    }
  ).coerceTypedAnswer;

  assert.equal(typeof coerceTypedAnswer, "function", "expected typed-answer validation");
  if (!coerceTypedAnswer) return;

  assert.equal(
    coerceTypedAnswer({ id: "email", label: "Work email", type: "text", required: true, promptTitle: "Email", promptDetail: "Ask for email" }, "not-an-email").ok,
    false,
  );
  assert.deepEqual(
    coerceTypedAnswer({ id: "site", label: "Website", type: "url", required: true, promptTitle: "Website", promptDetail: "Ask for website" }, "https://talkform.ai"),
    { ok: true, value: "https://talkform.ai" },
  );
  assert.deepEqual(
    coerceTypedAnswer({ id: "team", label: "Team size", type: "number", required: true, promptTitle: "Team", promptDetail: "Ask for team size" }, "12"),
    { ok: true, value: 12 },
  );
  assert.deepEqual(
    coerceTypedAnswer(
      {
        id: "channels",
        label: "Channels",
        type: "multi_select",
        required: true,
        promptTitle: "Channels",
        promptDetail: "Ask for channels",
        options: [
          { value: "email", label: "Email" },
          { value: "chat", label: "Live chat" },
        ],
      },
      "Email, live chat",
    ),
    { ok: true, value: ["email", "chat"] },
  );
});

test("classifyVoiceFailure maps voice errors to diagnostic outcomes and retryability", () => {
  assert.deepEqual(
    classifyVoiceFailure("microphone", { name: "NotAllowedError", message: "Permission denied" }),
    { outcome: "permission_denied", retryable: false, fallbackRecommended: true },
  );
  assert.deepEqual(
    classifyVoiceFailure("microphone", { name: "NotFoundError", message: "Requested device not found" }),
    { outcome: "no_microphone", retryable: false, fallbackRecommended: true },
  );
  assert.deepEqual(
    classifyVoiceFailure("lease", { status: 429, reason: "daily_limit", message: "The free voice allowance is currently exhausted." }),
    { outcome: "quota_exhausted", retryable: false, fallbackRecommended: true },
  );
  assert.deepEqual(
    classifyVoiceFailure("lease", { status: 503, reason: "disabled", message: "Voice is temporarily unavailable." }),
    { outcome: "unavailable", retryable: false, fallbackRecommended: true },
  );
  assert.deepEqual(
    classifyVoiceFailure("control", { message: "Voice monitoring could not connect. Continue with typing." }),
    { outcome: "control_timeout", retryable: true, fallbackRecommended: true },
  );
  assert.deepEqual(
    classifyVoiceFailure("sdp", { status: 409, message: "The voice lease is missing, expired, already used, or has no active controller." }),
    { outcome: "lease_conflict", retryable: true, fallbackRecommended: true },
  );
  assert.deepEqual(
    classifyVoiceFailure("connection", null),
    { outcome: "webrtc_failed", retryable: true, fallbackRecommended: true },
  );
});

test("mic permission denial state persists safely across template remounts", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  };
  assert.equal(readMicPermissionDenied(storage), false);
  writeMicPermissionDenied(storage, true);
  assert.equal(readMicPermissionDenied(storage), true);
  writeMicPermissionDenied(storage, false);
  assert.equal(readMicPermissionDenied(storage), false);
});
