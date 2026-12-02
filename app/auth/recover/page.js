import { hasPublicConfig } from "../../../lib/supabase/config.js";
import AuthShell from "../../login/auth-shell";
import EmailLink from "../email-link";

export const metadata = {
  title: "Reset password — Afterbounce",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function RecoverPage() {
  return (
    <AuthShell>
      {hasPublicConfig() ? (
        <EmailLink kind="recovery" />
      ) : (
        <>
          <h1>Account recovery is unavailable</h1>
          <p className="auth-lede">Open the link on the hosted Afterbounce site.</p>
        </>
      )}
      <a className="auth-demo" href="/try">Open the guest workspace →</a>
    </AuthShell>
  );
}
