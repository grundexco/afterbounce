import { uuidPattern } from "./hosted-validation.mjs";
import { isHostedMode } from "./supabase/config.js";

export function demoListeningPath() {
  const [token, firstMix, extra] = (process.env.AFTERBOUNCE_DEMO_LINK ?? "").split("/");
  // Local SQLite rooms issue 24-byte hex tokens. Hosted rooms use UUIDs.
  const validToken = uuidPattern.test(token) || (!isHostedMode() && /^[0-9a-f]{48}$/.test(token));
  if (extra !== undefined || !validToken || !uuidPattern.test(firstMix)) return null;
  return `/share/${token}?mix=${firstMix}`;
}
