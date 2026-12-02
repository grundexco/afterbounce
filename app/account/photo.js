"use server";

import { verifyAccountOwner } from "../../lib/supabase/account-owner.js";
import { createServerSupabase } from "../../lib/supabase/server.js";
import { profileImageUrl } from "../../lib/profile-image-server.mjs";

export async function readAccountPhoto(expectedOwner) {
  const db = await createServerSupabase();
  const session = await verifyAccountOwner(db.auth, expectedOwner);
  if (session.error) return null;
  const { data, error } = await db
    .from("ab_profiles")
    .select("avatar_image")
    .eq("owner_id", session.user.id)
    .maybeSingle();
  return error ? null : profileImageUrl(data?.avatar_image);
}
