import { isHostedMode, publicConfig } from "../../../lib/supabase/config";
export const dynamic = "force-dynamic";
let check,
  until = 0;
async function ready() {
  if (!isHostedMode()) return true;
  const { url, key } = publicConfig();
  if (!url || !key) return false;
  try {
    const res = await fetch(new URL("/auth/v1/health", url), {
      headers: { apikey: key },
      redirect: "error",
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}
export async function GET() {
  if (!check || Date.now() > until) {
    until = Date.now() + 30000;
    check = ready();
  }
  const ok = await check;
  return Response.json(
    { ok },
    {
      status: ok ? 200 : 503,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    },
  );
}
