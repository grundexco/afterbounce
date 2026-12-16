import { createServerClient } from "@supabase/ssr";
import { needsChallenge } from "./assurance.mjs";
import { cookies } from "next/headers";
import { publicConfig } from "./config.js";

export async function createServerSupabase() {
  const { url, key } = publicConfig();
  if (!url || !key) {
    throw Object.assign(new Error("Account services are being connected."), {
      status: 503,
    });
  }

  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changes) {
        // Route handlers write cookies directly. Proxy handles refresh for pages.
        try {
          for (const { name, value, options } of changes) {
            jar.set(name, value, options);
          }
        } catch (error) {
          if (!error.message?.includes("Cookies can only be modified"))
            throw error;
        }
      },
    },
  });
}

export async function requireAccount() {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (
    error &&
    (error.status >= 500 || error.name === "AuthRetryableFetchError")
  ) {
    throw Object.assign(
      new Error("Account services are temporarily unavailable."),
      {
        status: 503,
      },
    );
  }
  if (!data.user || error) {
    throw Object.assign(new Error("Sign in to open your workspace."), {
      status: 401,
    });
  }
  const user = data.user;
  if (await needsChallenge(supabase.auth, user))
    throw Object.assign(new Error("Verify your sign-in to continue."), {
      status: 401,
      challenge: true,
    });
  const name = user.user_metadata?.display_name;
  return {
    id: user.id,
    email: user.email,
    verifiedEmail: user.email_confirmed_at ? user.email : null,
    onboardingPending: user.user_metadata?.onboarding_status === "pending",
    displayName:
      (typeof name === "string" && name.trim().slice(0, 80)) ||
      user.email?.split("@")[0] ||
      "Producer",
  };
}
