import { hasPublicConfig } from "../../lib/supabase/config";
import { profileImageUrl } from "../../lib/profile-image-server.mjs";
import { blankProfile } from "../../lib/producer-profile.mjs";
import { createServerSupabase } from "../../lib/supabase/server";
import SettingsShell from "../settings/shell";
import { settingsViewer } from "../settings/viewer";
import ProfileEditor from "./editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile — Afterbounce" };

export default async function ProfilePage({ searchParams }) {
  const query = await searchParams;
  const viewer = await settingsViewer(
    "/profile",
    query.guest === "1",
  );
  let profile = blankProfile(
    viewer.account?.displayName ||
      (viewer.mode === "local" ? "Michael Grund" : ""),
  );
  let sharedTracks = [];
  if (viewer.account) {
    const db = await createServerSupabase();
    const [saved, tracks] = await Promise.all([
      db
        .from("ab_profiles")
        .select(
          "artist_name,handle,role,location,bio,website,sleeve,featured_token,published,revision,avatar_image,banner_image",
        )
        .eq("owner_id", viewer.account.id)
        .maybeSingle(),
      db
        .from("ab_tracks")
        .select("title,share_token")
        .eq("owner_id", viewer.account.id)
        .not("share_token", "is", null)
        .order("title"),
    ]);
    if (saved.error || tracks.error)
      throw new Error("Your profile is temporarily unavailable.");
    sharedTracks = tracks.data;
    if (saved.data)
      profile = {
        ...saved.data,
        avatar_image: profileImageUrl(saved.data.avatar_image),
        banner_image: profileImageUrl(saved.data.banner_image),
        handle: saved.data.handle || "",
        featured_token: sharedTracks.some(
          (track) => track.share_token === saved.data.featured_token,
        )
          ? saved.data.featured_token
          : "",
      };
  }
  return (
    <SettingsShell viewer={viewer} current="/profile" returnId={query.workspace}>
      <ProfileEditor
        mode={viewer.mode}
        canSignIn={hasPublicConfig()}
        accountId={viewer.account?.id}
        initial={profile}
        sharedTracks={sharedTracks}
      />
    </SettingsShell>
  );
}
