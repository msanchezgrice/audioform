import { audioformConfigSchema } from "@talkform/core";

export const IMPORTED_DRAFT_KEY = "talkform:imported-draft:v1";

export function readImportedDraft(storage: Pick<Storage, "getItem">) {
  const raw = storage.getItem(IMPORTED_DRAFT_KEY);
  return raw ? audioformConfigSchema.parse(JSON.parse(raw)) : null;
}
