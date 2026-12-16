import { hasPublicConfig, isHostedMode } from "../lib/supabase/config.js";
import PrivateSession from "./private-session";
import Workspace from "./workspace";
import ProjectRoom from "./projects/room";
import { createServerSupabase } from "../lib/supabase/server";
import { workspacePath } from "../lib/supabase/destination.js";
import { pageAccount } from "../lib/supabase/page-account.js";
import Landing from "./welcome/landing";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
  const query = await searchParams;
  const destination = workspacePath("/", query);
  const account = await pageAccount(destination, { allowGuest: true });
  if (!account)
    return isHostedMode() ? (
      <Landing returnTo={destination} />
    ) : (
      <Workspace canSignIn={hasPublicConfig()} />
    );
  // Existing detailed track links and saved edits keep their exact destinations.
  const detailed =
    query.view || query.project || query.track || query.mix || query.resume;
  let artistName = account.displayName;
  if (!detailed) {
    const db = await createServerSupabase();
    const { data } = await db
      .from("ab_profiles")
      .select("artist_name")
      .eq("owner_id", account.id)
      .maybeSingle();
    artistName = data?.artist_name || artistName;
  }
  return (
    <PrivateSession accountId={account.id}>
      {detailed ? (
        <Workspace account={account} hosted />
      ) : (
        <ProjectRoom
          account={account}
          artistName={artistName}
          initial={{ create: query.start === "upload" }}
        />
      )}
    </PrivateSession>
  );
}
