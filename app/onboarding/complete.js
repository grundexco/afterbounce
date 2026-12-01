"use server";

import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "../../lib/supabase/config.js";
import { workspaceDestination } from "../../lib/supabase/destination.js";
import { createServerSupabase } from "../../lib/supabase/server.js";

export async function completeOnboarding(
  expectedAccountId,
  displayName,
  destination,
) {
  const name = typeof displayName === "string" ? displayName.trim() : "";
  if (!name || name.length > 80)
    return { error: "Enter a producer name between 1 and 80 characters." };
  if (!isHostedMode() || !hasPublicConfig()) {
    return {
      error: "Account services are unavailable. Try again in a moment.",
    };
  }

  // Verify and update using the same request's session, even if another tab switches accounts.
  const { auth } = await createServerSupabase();
  const { data, error } = await auth.getUser();
  if (error?.status >= 500 || error?.name === "AuthRetryableFetchError") {
    return { error: "We couldn’t reach your account. Try again." };
  }
  if (error || !data.user || data.user.id !== expectedAccountId) {
    return {
      error: "Your signed-in account changed. Reopen the library to continue.",
    };
  }
  const saved = await auth.updateUser({
    data: { display_name: name, onboarding_status: "complete" },
  });
  if (saved.error) {
    return { error: "Your profile couldn’t be saved. Try again." };
  }
  redirect(workspaceDestination(destination));
}
