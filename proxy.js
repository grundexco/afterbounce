import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { publicConfig } from "./lib/supabase/config.js";

export async function proxy(request) {
  let response = NextResponse.next({ request });
  const { url, key } = publicConfig();
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(changes, headers) {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes) {
          response.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(headers || {})) {
          response.headers.set(name, value);
        }
      },
    },
  });
  await supabase.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/",
    "/welcome",
    "/account",
    "/profile",
    "/settings/:path*",
    "/onboarding",
    "/login",
    "/visualizer/:path*",
  ],
};
