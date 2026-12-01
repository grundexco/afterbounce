"use server";

import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "../../lib/supabase/config.js";
import { workspaceDestination } from "../../lib/supabase/destination.js";
import { createServerSupabase } from "../../lib/supabase/server.js";

async function verifiedAccount(expectedAccountId) {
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
  return { auth, user: data.user };
}

export async function completeOnboarding(
  expectedAccountId,
  displayName,
  destination,
) {
  const name = typeof displayName === "string" ? displayName.trim() : "";
  const keepExisting = displayName === null;
  if (!keepExisting && (!name || name.length > 60))
    return { error: "Enter a producer name between 1 and 60 characters." };
  const session = await verifiedAccount(expectedAccountId);
  if (session.error) return { error: session.error };
  if (
    keepExisting &&
    session.user.user_metadata?.onboarding_status === "pending"
  ) {
    return { error: "Choose a producer name to finish setup." };
  }
  const metadata = { onboarding_status: "complete" };
  if (!keepExisting) metadata.display_name = name;
  const saved = await session.auth.updateUser({ data: metadata });
  if (saved.error) {
    return { error: "Your profile couldn’t be saved. Try again." };
  }
  redirect(workspaceDestination(destination));
}

export async function leaveOnboarding(expectedAccountId) {
  const session = await verifiedAccount(expectedAccountId);
  if (session.error) return { error: session.error };
  if (session.user.user_metadata?.onboarding_status !== "pending") {
    return { error: "Setup has already finished. Reopen your library." };
  }
  const { error } = await session.auth.signOut({ scope: "local" });
  if (error)
    return { error: "Couldn’t sign out. Check your connection and try again." };
  redirect("/login");
}
