import { createServerSupabase } from "../../../lib/supabase/server.js";
import { workspaceDestination } from "../../../lib/supabase/destination.js";

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  let target = "/login?error=link";
  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      target =
        url.searchParams.get("flow") === "recovery"
          ? "/account?reset=1"
          : workspaceDestination(url.searchParams.get("next"));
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
