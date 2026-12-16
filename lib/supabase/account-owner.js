import { needsChallenge } from "./assurance.mjs";
import { hasPublicConfig, isHostedMode } from "./config.js";

export async function verifiedAccount(expectedAccountId) {
  if (!isHostedMode() || !hasPublicConfig()) {
    return {
      error: "Account services are unavailable. Try again in a moment.",
      status: 503,
    };
  }
  const { createServerSupabase } = await import("./server.js");
  const { auth } = await createServerSupabase();
  return verifyAccountOwner(auth, expectedAccountId);
}

// Keep subsequent writes on the same request's verified session.
export async function verifyAccountOwner(auth, expectedAccountId) {
  const { data, error } = await auth.getUser();
  if (error?.status >= 500 || error?.name === "AuthRetryableFetchError") {
    return { error: "We couldn’t reach your account. Try again.", status: 503 };
  }
  if (error || !data.user || data.user.id !== expectedAccountId) {
    return {
      error: "Your signed-in account changed. Reopen the library to continue.",
      status: 409,
    };
  }
  if (await needsChallenge(auth, data.user))
    return { error: "Verify your sign-in to continue.", status: 401 };
  return { auth, user: data.user };
}
