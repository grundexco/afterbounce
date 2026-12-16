import { redirect } from "next/navigation";
import { pageAccount } from "../../lib/supabase/page-account.js";
import { authDestination } from "../../lib/supabase/destination.js";
import AuthShell from "../login/auth-shell";
export const metadata = { title: "Enter Afterbounce" };
export default async function Enter({ searchParams }) {
  const next = authDestination((await searchParams).next);
  const account = await pageAccount(next, {
    allowGuest: true,
    allowPending: true,
  });
  if (account) redirect(next);
  const login =
    next === "/" ? "/login" : "/login?next=" + encodeURIComponent(next);
  return (
    <AuthShell>
      <h1>Open Afterbounce</h1>
      <p className="auth-lede">
        Keep your projects in an account or explore with sample tracks.
      </p>
      <div className="enter-choices">
        <a className="auth-action" href={login}>
          Sign in <span aria-hidden="true">↗</span>
        </a>
        <a href={login + (next === "/" ? "?" : "&") + "mode=register"}>
          Create an account <span aria-hidden="true">↗</span>
        </a>
        <a href="/demo/listen">
          Try the demo workspace <span aria-hidden="true">→</span>
        </a>
      </div>
      <small>Guest files and comments reset when you leave or reload.</small>
    </AuthShell>
  );
}
