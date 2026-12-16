"use server";

import { createServerSupabase } from "../../lib/supabase/server";
import { verifyAccountOwner } from "../../lib/supabase/account-owner";
import { profileImageBytes } from "../../lib/profile-image-server.mjs";
import { profileValues } from "../../lib/producer-profile.mjs";

export async function saveProfile(accountId, revision, draft) {
  const db = await createServerSupabase();
  const session = await verifyAccountOwner(db.auth, accountId);
  if (session.error) return { error: session.error };
  if (!Number.isSafeInteger(revision) || revision < 0 || revision >= 2147483647)
    return { error: "Reload your profile before saving." };
  let values;
  try {
    values = profileValues(draft);
  } catch (error) {
    return { error: error.message };
  }
  if (values.featured_token) {
    const { data, error } = await db
      .from("ab_tracks")
      .select("id")
      .eq("owner_id", accountId)
      .eq("share_token", values.featured_token)
      .maybeSingle();
    if (error)
      return { error: "Couldn’t check the featured track. Try again." };
    if (!data)
      return {
        error:
          "That listening link is no longer active. Choose another shared track.",
      };
  }
  const row = { ...values, revision: revision + 1 };
  for (const field of ["avatar_image", "banner_image"]) {
    if (Object.hasOwn(values, field)) row[field] = profileImageBytes(values[field]);
  }
  const table = db.from("ab_profiles");
  const statement =
    revision === 0
      ? table.insert({ ...row, owner_id: accountId })
      : table.update(row).eq("owner_id", accountId).eq("revision", revision);
  const { data, error } = await statement.select("revision").maybeSingle();
  if (error?.code === "23505") {
    if (error.message.includes("ab_profiles_handle_key"))
      return { error: "That username is already in use. Try another." };
    return {
      error: "Your profile changed in another tab. Reload before saving.",
    };
  }
  if (error?.code === "23514" && error.message.includes("_image_check"))
    return { error: "Choose a smaller profile photo or banner and try again." };
  if (error) return { error: "Your profile couldn’t be saved. Try again." };
  if (!data)
    return {
      error: "Your profile changed in another tab. Reload before saving.",
    };
  return {
    profile: {
      ...values,
      handle: values.handle || "",
      featured_token: values.featured_token || "",
      revision: data.revision,
    },
  };
}
