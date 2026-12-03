import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "../../../lib/supabase/config.js";
import { authDestination } from "../../../lib/supabase/destination.js";
import AuthShell from "../../login/auth-shell";
import Credentials from "../../login/credentials";

export const dynamic = "force-dynamic";
export const metadata = { title: "Demo studio — Afterbounce" };

export default async function DemoStudioPage({ searchParams }) {
  if (!isHostedMode()) redirect("/");
  if (!hasPublicConfig()) redirect("/login");
  const { next } = await searchParams;
  return (
    <AuthShell>
      <Credentials
        demoEmail="studio-demo@afterbounce.example"
        next={authDestination(next)}
      />
      <a className="auth-demo" href="/try">
        Try the guest workspace <span aria-hidden="true">↗</span>
      </a>
    </AuthShell>
  );
}
