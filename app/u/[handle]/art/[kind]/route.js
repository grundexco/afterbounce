import { handlePattern } from "../../../../../lib/producer-profile.mjs";
import {
  hasPublicConfig,
  isHostedMode,
} from "../../../../../lib/supabase/config.js";
import { createServerSupabase } from "../../../../../lib/supabase/server.js";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { handle, kind } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (
    !isHostedMode() ||
    !hasPublicConfig() ||
    !handlePattern.test(handle.toLowerCase()) ||
    !["avatar", "banner"].includes(kind)
  )
    return new Response(null, { status: 404, headers });
  const db = await createServerSupabase();
  const { data, error } = await db.rpc("ab_public_profile_image", {
    profile_handle: handle.toLowerCase(),
    image_kind: kind,
  });
  if (error) return new Response(null, { status: 503, headers });
  if (!data) return new Response(null, { status: 404, headers });
  return new Response(Buffer.from(data.slice(2), "hex"), {
    headers: { ...headers, "Content-Type": "image/jpeg" },
  });
}
