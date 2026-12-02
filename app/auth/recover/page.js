import { hasPublicConfig } from "../../../lib/supabase/config.js";
import AuthShell from "../../login/auth-shell";
import RecoveryLink from "./recovery-link";

export const metadata = {
  title: "Reset password — Afterbounce",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function RecoverPage() {
  return (
    <AuthShell>
      {hasPublicConfig() ? (
        <RecoveryLink />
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
