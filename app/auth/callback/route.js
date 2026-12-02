import { createServerSupabase } from "../../../lib/supabase/server.js";
import { authDestination } from "../../../lib/supabase/destination.js";

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const recovery = url.searchParams.get("flow") === "recovery";
  let target = recovery ? "/login?mode=recover&error=link" : "/login?error=link";
  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      target =
        recovery
          ? "/settings/account?reset=1"
          : authDestination(url.searchParams.get("next"));
    }
  }
  // Preserve the browser host behind local and hosted reverse proxies.
  return new Response(null, {
    status: 303,
    headers: {
      Location: target,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
