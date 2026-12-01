import { redirect } from "next/navigation";
import { pageAccount } from "../../lib/supabase/page-account.js";
import PrivateSession from "../private-session";
import AuthShell from "../login/auth-shell";
import Settings from "./settings";

export const metadata = { title: "Account — Afterbounce" };
export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }) {
  const query = await searchParams;
  const recovery = query.reset === "1";
  const account = await pageAccount(
    recovery ? "/account?reset=1" : "/account",
    {
      allowPending: recovery,
    },
  );
  if (!account) redirect("/");
  return (
    <PrivateSession accountId={account.id}>
      <AuthShell>
        <Settings account={account} recovery={recovery} />
      </AuthShell>
    </PrivateSession>
  );
}
