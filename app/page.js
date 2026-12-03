import { hasPublicConfig, isHostedMode } from "../lib/supabase/config.js";
import PrivateSession from "./private-session";
import Workspace from "./workspace";
import { workspacePath } from "../lib/supabase/destination.js";
import { pageAccount } from "../lib/supabase/page-account.js";
import { demoListeningPath } from "../lib/demo-listening.js";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
  const account = await pageAccount(workspacePath("/", await searchParams), { allowGuest: true });
  if (!account) return <Workspace guest={isHostedMode()} canSignIn={hasPublicConfig()} showDemo={!!demoListeningPath()} />;
  return (
    <PrivateSession accountId={account.id}>
      <Workspace account={account} hosted />
    </PrivateSession>
  );
}
