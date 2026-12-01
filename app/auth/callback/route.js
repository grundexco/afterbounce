import { NextResponse } from "next/server";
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
  const response = NextResponse.redirect(new URL(target, url.origin));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
