import Workspace from "../workspace";
import { hasPublicConfig } from "../../lib/supabase/config.js";

export const metadata = { title: "Guest library — Afterbounce" };

export default function GuestLibrary() {
  return <Workspace guest canSignIn={hasPublicConfig()} />;
}
