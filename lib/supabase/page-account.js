import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "./config.js";
import { onboardingPath } from "./destination.js";
import { requireAccount } from "./server.js";

export async function pageAccount(returnTo, { allowPending = false, allowGuest = false } = {}) {
  if (!isHostedMode()) return null;
  if (!hasPublicConfig()) {
    if (allowGuest) return null;
    redirect("/login");
  }
  let account;
  try {
    account = await requireAccount();
  } catch (error) {
    if(error.challenge)redirect("/login?verify=1&next="+encodeURIComponent(returnTo));
    if (error.status === 401) {
      if (allowGuest) return null;
      redirect("/login?next=" + encodeURIComponent(returnTo));
    }
    throw error;
  }
  if (account.onboardingPending && !allowPending)
    redirect(onboardingPath(returnTo));
  return account;
}
