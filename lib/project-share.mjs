import { AppError } from "./recipe-validation.mjs";

export function projectShareFields(fields) {
  if (typeof fields?.enabled !== "boolean" || !Number.isSafeInteger(fields.expected_revision) ||
      fields.expected_revision < 0 || fields.expected_revision > 2147483647) {
    throw new AppError("Provide the link setting and its last known revision.");
  }
  return { enabled: fields.enabled, expected_revision: fields.expected_revision };
}
