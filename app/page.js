import PrivateSession from "./private-session";
import Workspace from "./workspace";
import { workspacePath } from "../lib/supabase/destination.js";
import { pageAccount } from "../lib/supabase/page-account.js";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
  const account = await pageAccount(workspacePath("/", await searchParams));
  if (!account) return <Workspace />;
  return (
    <PrivateSession accountId={account.id}>
      <Workspace account={account} hosted />
    </PrivateSession>
  );
}
