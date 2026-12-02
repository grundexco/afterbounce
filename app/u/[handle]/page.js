import { notFound } from "next/navigation";
import { isHostedMode, hasPublicConfig } from "../../../lib/supabase/config";
import { createServerSupabase } from "../../../lib/supabase/server";
import { handlePattern } from "../../../lib/producer-profile.mjs";
import ArtistCard from "../../profile/artist-card";
import "../../profile/artist.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artist profile — Afterbounce" };

export default async function ArtistPage({ params }) {
  const { handle } = await params;
  if (
    !handlePattern.test(handle.toLowerCase()) ||
    !isHostedMode() ||
    !hasPublicConfig()
  )
    notFound();
  const db = await createServerSupabase();
  const { data, error } = await db
    .rpc("ab_public_profile", { profile_handle: handle.toLowerCase() })
    .maybeSingle();
  if (error) throw new Error("Artist profiles are temporarily unavailable.");
  if (!data) notFound();
  const featured = data.featured_token
    ? { share_token: data.featured_token, title: data.featured_title }
    : null;
  return (
    <>
      <header className="topbar">
        <a className="brand" href="/">
          afterbounce<span className="brand-dot">.</span>
        </a>
        <a href="/">Open workspace</a>
      </header>
      <main className="public-artist">
        <ArtistCard profile={data} featured={featured} />
      </main>
      <footer>Made for MIS325.</footer>
    </>
  );
}
