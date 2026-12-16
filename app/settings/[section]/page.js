import { notFound, redirect } from "next/navigation";
import { hasPublicConfig } from "../../../lib/supabase/config";
import SettingsShell from "../shell";
import { settingsViewer } from "../viewer";
import Security from "../../account/security";
import LinkSharing from "../link-sharing";
import Appearance from "../appearance";
import LocalAccount from "../local-account";
import AccountSettings from "../../account/settings";
import "../../login/auth.css";

const sections = {
  account: "Account",
  privacy: "Privacy",
  links: "Link sharing",
  language: "Language",
  appearance: "Appearance",
  subscription: "Subscription",
};
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { section } = await params;
  return {
    title:
      (Object.hasOwn(sections, section) ? sections[section] : "Settings") +
      " — Afterbounce",
  };
}

export default async function SettingsPage({ params, searchParams }) {
  const [{ section }, query] = await Promise.all([params, searchParams]);
  if (!Object.hasOwn(sections, section)) notFound();
  const path = "/settings/" + section;
  const recovery = section === "account" && query.reset === "1";
  const viewer = await settingsViewer(
    path,
    query.guest === "1" && !recovery,
    recovery,
  );
  if (recovery && viewer.mode === "guest")
    redirect("/login?next=" + encodeURIComponent("/account?reset=1"));
  let content;
  if (section === "links")
    content = (
      <>
        <h1>Link sharing</h1>
        {viewer.mode === "guest" ? (
          <div className="pref-lede">
            <p>
              Sign in to see and manage your track and project links. Guest
              projects are private and temporary.
            </p>
            <a
              href="/login?next=%2Fsettings%2Flinks"
              className="button primary"
            >
              Sign in
            </a>
          </div>
        ) : (
          <LinkSharing local={viewer.mode === "local"} />
        )}
      </>
    );
  if (section === "privacy")
    content = (
      <>
        <h1>Privacy</h1>
        <p className="pref-lede">
          Projects are private by default. General links can be forwarded. Use a
          selected version link to add an expiration, passphrase or verified
          email restriction.
        </p>
        <dl className="plan-details">
          <div>
            <dt>Link sharing</dt>
            <dd>
              Control which links allow comments or downloads.{" "}
              <a
                href={
                  viewer.mode === "guest"
                    ? "/settings/links?guest=1"
                    : "/settings/links"
                }
              >
                Manage links →
              </a>
            </dd>
          </div>
          {viewer.account && (
            <div>
              <dt>Account security</dt>
              <dd>
                <a href="/settings/account">Change password or sign out →</a>
              </dd>
            </div>
          )}
          <div>
            <dt>Artist page</dt>
            <dd>
              Visibility is independent of your tracks.{" "}
              <a
                href={viewer.mode === "guest" ? "/profile?guest=1" : "/profile"}
              >
                Edit profile visibility →
              </a>
            </dd>
          </div>
        </dl>
        {viewer.account && <Security accountId={viewer.account.id} />}
      </>
    );
  if (section === "language")
    content = (
      <>
        <h1>Language</h1>
        <p className="pref-lede">
          Afterbounce is currently available in English. Artist names and
          comments can use any language.
        </p>
      </>
    );
  if (section === "appearance") content = <Appearance />;
  if (section === "subscription")
    content = (
      <>
        <h1>Subscription</h1>
        <p className="pref-lede">Afterbounce is free to use.</p>
        <dl className="plan-details">
          <div>
            <dt>Current plan</dt>
            <dd>Free</dd>
          </div>
          <div>
            <dt>Billing</dt>
            <dd>No payment method required</dd>
          </div>
        </dl>
        <p className="pref-note">
          Concept only · A future Studio plan could include more audio storage
          and longer access to exported videos. No paid plan is available.
        </p>
      </>
    );
  if (section === "account") {
    if (viewer.account)
      content = (
        <section className="settings-account-panel">
          <AccountSettings account={viewer.account} recovery={recovery} />
        </section>
      );
    else if (viewer.mode === "local") content = <LocalAccount />;
    else
      content = (
        <>
          <h1>Account</h1>
          <p className="pref-lede">
            Your guest library and profile preview stay in this browser.
            {hasPublicConfig() &&
              " Sign in for a separate cloud library and public profile."}
          </p>
          {hasPublicConfig() && (
            <a
              className="button primary"
              href="/login?next=%2Fsettings%2Faccount"
            >
              Sign in
            </a>
          )}{" "}
          <a className="button secondary" href="/try">
            Open guest library
          </a>
        </>
      );
  }
  return (
    <SettingsShell
      viewer={viewer}
      current={path}
      returnId={recovery ? null : query.workspace}
    >
      {content}
    </SettingsShell>
  );
}
