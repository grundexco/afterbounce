import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "../../lib/supabase/config";
import { requireAccount } from "../../lib/supabase/server";
import { onboardingPath } from "../../lib/supabase/destination";

export async function settingsViewer(
  path,
  explicitGuest = false,
  recovery = false,
) {
  if (explicitGuest) return { mode: "guest" };
  if (!isHostedMode()) return { mode: "local" };
  if (!hasPublicConfig()) return { mode: "guest" };
  let account;
  try {
    account = await requireAccount();
  } catch (error) {
    if (error.challenge)
      redirect("/login?verify=1&next=" + encodeURIComponent(path));
    if (error.status === 401) return { mode: "guest" };
    throw error;
  }
  if (account.onboardingPending && !recovery) redirect(onboardingPath(path));
  return { mode: "account", account };
}
