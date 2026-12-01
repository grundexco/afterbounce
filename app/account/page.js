import { redirect } from "next/navigation";
import { pageAccount } from "../../lib/supabase/page-account.js";
import AuthShell from "../login/auth-shell";
import Settings from "./settings";

export const metadata = { title: "Account — Afterbounce" };
export const dynamic = "force-dynamic";

export default async function AccountPage({ searchParams }) {
  const account = await pageAccount("/account");
  if (!account) redirect("/");
  const query = await searchParams;
  return (
    <AuthShell>
      <Settings account={account} recovery={query.reset === "1"} />
    </AuthShell>
  );
}
