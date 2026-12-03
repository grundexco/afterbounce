import { notFound, redirect } from "next/navigation";
import { uuidPattern } from "../../../lib/hosted-validation.mjs";
import { guestMixId, workspacePath } from "../../../lib/supabase/destination.js";
import { pageAccount } from "../../../lib/supabase/page-account.js";
import PrivateSession from "../../private-session";
import CopyConfirmation from "../confirmation";
import "../../login/auth.css";
import "../guest-copy.css";

export const metadata = { title: "Copy guest track — Afterbounce" };
export const dynamic = "force-dynamic";

export default async function GuestCopyPage({ params, searchParams }) {
  const { trackId } = await params;
  if (!uuidPattern.test(trackId)) notFound();
  const source = trackId.toLowerCase();
  const mix = guestMixId((await searchParams).mix);
  const guestPath = workspacePath("/try", { track: source, mix });
  const account = await pageAccount(workspacePath("/guest-copy/" + source, { mix }));
  if (!account) redirect(guestPath);
  return (
    <PrivateSession accountId={account.id}>
      <CopyConfirmation key={account.id + source} trackId={source} account={account} guestPath={guestPath} />
    </PrivateSession>
  );
}
