import Landing from "./landing";
import { pageAccount } from "../../lib/supabase/page-account.js";

export const dynamic = "force-dynamic";
export const metadata = { title: "Afterbounce — One link. Every mix." };

export default async function WelcomePage() {
  const account = await pageAccount("/", { allowGuest: true, allowPending: true });
  return <Landing signedIn={Boolean(account)} />;
}
