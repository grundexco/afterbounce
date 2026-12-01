import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "./config.js";
import { onboardingPath } from "./destination.js";
import { requireAccount } from "./server.js";

export async function pageAccount(returnTo, { allowPending = false } = {}) {
  if (!isHostedMode()) return null;
  if (!hasPublicConfig()) redirect("/login");
  let account;
  try {
    account = await requireAccount();
  } catch (error) {
    if (error.status === 401) {
      redirect("/login?next=" + encodeURIComponent(returnTo));
    }
    throw error;
  }
  if (account.onboardingPending && !allowPending)
    redirect(onboardingPath(returnTo));
  return account;
}
