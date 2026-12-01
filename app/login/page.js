import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "../../lib/supabase/config.js";
import { workspaceDestination } from "../../lib/supabase/destination.js";
import AuthShell from "./auth-shell";
import Credentials from "./credentials";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — Afterbounce" };

export default async function LoginPage({ searchParams }) {
  if (!isHostedMode()) redirect("/");
  const query = await searchParams;
  return (
    <AuthShell>
      {hasPublicConfig() ? (
        <Credentials
          next={workspaceDestination(query.next)}
          linkError={query.error === "link"}
        />
      ) : (
        <>
          <h1>Workspace setup in progress</h1>
          <p className="auth-lede">
            Sign-in will open when the account service is connected.
          </p>
        </>
      )}
      <a className="auth-demo" href="/demo">
        Listen to a demo <span aria-hidden="true">↗</span>
      </a>
    </AuthShell>
  );
}
