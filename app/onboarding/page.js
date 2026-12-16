import { redirect } from "next/navigation";
import { pageAccount } from "../../lib/supabase/page-account.js";
import { workspaceDestination } from "../../lib/supabase/destination.js";
import PrivateSession from "../private-session";
import AuthShell from "../login/auth-shell";
import Welcome from "./welcome";

export const metadata = { title: "Welcome — Afterbounce" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }) {
  const query = await searchParams;
  const next = workspaceDestination(query.next);
  const account = await pageAccount(next, {
    allowPending: true,
  });
  if (!account) redirect("/");
  if (!account.onboardingPending) redirect(next);
  const welcome = (
    <AuthShell>
      <Welcome account={account} next={next} workspace={query.workspace} />
    </AuthShell>
  );
  return account ? (
    <PrivateSession accountId={account.id}>{welcome}</PrivateSession>
  ) : (
    welcome
  );
}
