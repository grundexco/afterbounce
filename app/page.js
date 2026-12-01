import Workspace from "./workspace";
import { workspacePath } from "../lib/supabase/destination.js";
import { pageAccount } from "../lib/supabase/page-account.js";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }) {
  const account = await pageAccount(workspacePath("/", await searchParams));
  return <Workspace account={account} hosted={Boolean(account)} />;
}
