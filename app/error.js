"use client";

import AuthShell from "./login/auth-shell";

export default function PageError({ retry }) {
  return (
    <AuthShell>
      <h1>We couldn’t open this page.</h1>
      <p className="auth-lede" role="alert">Check your connection and try again.</p>
      <button className="auth-action" type="button" onClick={retry}>Try again</button>
      <a className="auth-demo" href="/">Back to Afterbounce</a>
    </AuthShell>
  );
}
