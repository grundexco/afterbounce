import "./landing.css";
import "./release.css";
import "./public.css";

export function PublicHeader({
  app = "/enter",
  signedIn = false,
  current = "",
}) {
  return (
    <header className="landing-header">
      <a
        href="/welcome"
        className="landing-brand"
        aria-label="Afterbounce home"
      >
        afterbounce<span>.</span>
      </a>
      <nav aria-label="Main">
        {["Features", "Pricing", "About"].map((title) => (
          <a
            key={title}
            href={"/" + title.toLowerCase()}
            aria-current={current === title.toLowerCase() ? "page" : undefined}
          >
            {title}
          </a>
        ))}
        <a className="landing-signin" href={app}>
          {signedIn ? "Open projects" : "Enter app"}{" "}
          <span aria-hidden="true">↗</span>
        </a>
      </nav>
    </header>
  );
}
export function PublicFooter() {
  return (
    <footer className="landing-footer site-footer">
      <div>
        <a className="landing-brand" href="/welcome">
          afterbounce<span>.</span>
        </a>
        <small>Made for MIS325.</small>
      </div>
      <nav aria-label="Footer">
        <a href="/terms">Terms of use</a>
        <a href="/privacy">Privacy</a>
        <a href="/cookies">Cookies</a>
        <a href="/contact">Contact us</a>
      </nav>
    </footer>
  );
}
