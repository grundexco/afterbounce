import { uuidPattern } from "./hosted-validation.mjs";

export function demoListeningPath() {
  const [token, firstMix, extra] = (process.env.AFTERBOUNCE_DEMO_LINK ?? "").split("/");
  if (extra !== undefined || !uuidPattern.test(token) || !uuidPattern.test(firstMix)) return null;
  return `/share/${token}?mix=${firstMix}`;
}
