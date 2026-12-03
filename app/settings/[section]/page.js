import { notFound, redirect } from "next/navigation";
import { hasPublicConfig } from "../../../lib/supabase/config";
import SettingsShell from "../shell";
import { settingsViewer } from "../viewer";
import Appearance from "../appearance";
import LocalAccount from "../local-account";
import AccountSettings from "../../account/settings";
import "../../login/auth.css";

const sections = {
  account: "Account",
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
          Paid subscriptions are planned for a future release.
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
    <SettingsShell viewer={viewer} current={path} returnId={recovery ? null : query.workspace}>
      {content}
    </SettingsShell>
  );
}
