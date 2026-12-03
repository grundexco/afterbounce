import { AppError } from "./recipe-validation.mjs";
import { uuidPattern } from "./hosted-validation.mjs";

function trackIds(value) {
  if (!Array.isArray(value)) throw new AppError("Provide the full project track order.");
  const ids = new Set();
  for (const id of value) {
    if (typeof id !== "string" || !uuidPattern.test(id) || ids.has(id.toLowerCase()))
      throw new AppError("Each track must appear exactly once in the project order.");
    ids.add(id.toLowerCase());
  }
  return ids;
}

export function projectOrderFields(fields) {
  const expected = trackIds(fields?.expected_track_ids);
  const next = trackIds(fields?.track_ids);
  if (next.size !== expected.size || [...next].some((id) => !expected.has(id)))
    throw new AppError("Reorder the same set of project tracks.");
  return { expected_track_ids: [...expected], track_ids: [...next] };
}

// A retry of the winning order succeeds, even when its expected order is stale.
export function checkProjectOrder(current, { expected_track_ids, track_ids }) {
  const matches = (ids) => ids.length === current.length && current.every((id, i) => id === ids[i]);
  if (matches(track_ids)) return;
  if (!matches(expected_track_ids))
    throw new AppError("This project’s tracks or listening order changed. Review the latest order and try again.", 409);
}
