import "./auth.css";

export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <a className="auth-wordmark" href="/" aria-label="Afterbounce home">
          afterbounce<span>.</span>
        </a>
      </header>
      <main className="auth-main">
        <div className="auth-record" aria-hidden="true">
          <div className="auth-record-label">
            <i />
          </div>
        </div>
        <section className="auth-panel">{children}</section>
      </main>
      <footer className="auth-footer">Made for MIS325.</footer>
    </div>
  );
}
