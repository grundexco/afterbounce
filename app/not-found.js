import AuthShell from "./login/auth-shell";

export default function NotFound() {
  return (
    <AuthShell>
      <h1>We couldn’t find this page.</h1>
      <p className="auth-lede">If you’re reviewing a mix, ask the producer for a current listening link.</p>
      <a className="auth-inline" href="/">Back to Afterbounce</a>
    </AuthShell>
  );
}
