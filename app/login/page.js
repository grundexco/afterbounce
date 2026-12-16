import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "../../lib/supabase/config.js";
import { authDestination } from "../../lib/supabase/destination.js";
import { SignInChallenge } from "../account/security";
import AuthShell from "./auth-shell";
import Credentials from "./credentials";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — Afterbounce" };

export default async function LoginPage({ searchParams }) {
  if (!isHostedMode()) redirect("/");
  const query = await searchParams;
  return (
    <AuthShell>
      {hasPublicConfig() && query.verify === "1" ? (
        <SignInChallenge next={authDestination(query.next)} />
      ) : hasPublicConfig() ? (
        <Credentials
          next={authDestination(query.next)}
          publicEmailEnabled={process.env.AFTERBOUNCE_PUBLIC_EMAIL === "1"}
          initialMode={
            ["register", "recover", "resend"].includes(query.mode)
              ? query.mode
              : "signin"
          }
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
      <a className="auth-demo" href="/demo/listen">
        Try the demo <span aria-hidden="true">↗</span>
      </a>
    </AuthShell>
  );
}
