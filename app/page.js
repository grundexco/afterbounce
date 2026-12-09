import { hasPublicConfig, isHostedMode } from "../lib/supabase/config.js";
import PrivateSession from "./private-session";
import Workspace from "./workspace";
import { workspacePath } from "../lib/supabase/destination.js";
import { pageAccount } from "../lib/supabase/page-account.js";
import Landing from "./welcome/landing";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
  const destination = workspacePath("/", await searchParams);
  const account = await pageAccount(destination, { allowGuest: true });
  if (!account) return isHostedMode() ? <Landing returnTo={destination} /> : <Workspace canSignIn={hasPublicConfig()} />;
  return (
    <PrivateSession accountId={account.id}>
      <Workspace account={account} hosted />
    </PrivateSession>
  );
}
