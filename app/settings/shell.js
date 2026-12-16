import SettingsBack from "./settings-back";
import { settingsReturnId } from "../../lib/settings-return.mjs";
import PrivateSession from "../private-session";
import "./settings.css";

const destinations = [
  ["/settings/account", "Account"],
  ["/settings/links", "Link sharing"],
  ["/settings/privacy", "Privacy"],
  ["/settings/appearance", "Appearance"],
  ["/settings/subscription", "Subscription"],
  ["/settings/language", "Language"],
];

export default function SettingsShell({ viewer, current, returnId, children }) {
  const guest = viewer.mode === "guest";
  const params = new URLSearchParams();
  if (guest) params.set("guest", "1");
  const token = settingsReturnId(returnId);
  if (token) params.set("workspace", token);
  const query = params.size ? "?" + params : "";
  const content = (
    <div
      className={
        current === "/profile" ? "preferences artist-profile" : "preferences"
      }
    >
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
        <SettingsBack owner={viewer.account?.id || viewer.mode} token={token} />
      </header>
      <div className="preferences-body">
        {current !== "/profile" && (
          <nav className="preferences-nav" aria-label="Workspace preferences">
            {destinations.map(([path, name]) => (
              <a
                key={path}
                href={path + query}
                aria-current={current === path ? "page" : undefined}
              >
                {name}
              </a>
            ))}
          </nav>
        )}
        <main className="preferences-main">
          {children}
          {current !== "/profile" && <nav className="policy-links" aria-label="About your data">
            <a href="/privacy">Privacy policy</a>
            <a href="/cookies">Cookies</a>
            <a href="/terms">Terms of use</a>
            <a href="/contact">Contact us</a>
          </nav>}
        </main>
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
