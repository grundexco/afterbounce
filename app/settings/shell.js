import PrivateSession from "../private-session";
import "./settings.css";

const destinations = [
  ["/profile", "Profile"],
  ["/settings/account", "Account"],
  ["/settings/appearance", "Appearance"],
  ["/settings/subscription", "Subscription"],
];

export default function SettingsShell({ viewer, current, children }) {
  const guest = viewer.mode === "guest";
  const content = (
    <div className="preferences">
      <header className="preferences-bar">
        <a
          className="brand"
          href={guest ? "/try" : "/"}
          aria-label="Afterbounce workspace"
        >
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          afterbounce<span className="brand-dot">.</span>
        </a>
        <a className="preferences-back" href={guest ? "/try" : "/"}>
          ← Back to library
        </a>
      </header>
      <div className="preferences-body">
        <nav className="preferences-nav" aria-label="Workspace preferences">
          {destinations.map(([path, name]) => (
            <a
              key={path}
              href={path + (guest ? "?guest=1" : "")}
              aria-current={current === path ? "page" : undefined}
            >
              {name}
            </a>
          ))}
        </nav>
        <main className="preferences-main">{children}</main>
      </div>
      <footer>Made for MIS325.</footer>
    </div>
  );
  return viewer.account ? (
    <PrivateSession accountId={viewer.account.id}>{content}</PrivateSession>
  ) : (
    content
  );
}
