import { redirect } from "next/navigation";
import { pageAccount } from "../../lib/supabase/page-account.js";
import {
  onboardingPath,
  workspaceDestination,
} from "../../lib/supabase/destination.js";
import PrivateSession from "../private-session";
import AuthShell from "../login/auth-shell";
import Welcome from "./welcome";

export const metadata = { title: "Welcome — Afterbounce" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }) {
  const query = await searchParams;
  const next = workspaceDestination(query.next);
  const replay = query.replay === "1";
  const account = await pageAccount(
    replay ? onboardingPath(next, true) : next,
    {
      allowPending: true,
    },
  );
  if (!account && !replay) redirect("/");
  if (account && !account.onboardingPending && !replay) redirect(next);
  const welcome = (
    <AuthShell>
      <Welcome
        account={account}
        next={next}
        workspace={query.workspace}
        replay={replay && !account?.onboardingPending}
      />
    </AuthShell>
  );
  return account ? (
    <PrivateSession accountId={account.id}>{welcome}</PrivateSession>
  ) : (
    welcome
  );
}
