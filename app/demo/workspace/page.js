import Workspace from "../../workspace";
import { hasPublicConfig } from "../../../lib/supabase/config.js";

export const metadata = { title: "Demo workspace — Afterbounce" };
export const dynamic = "force-dynamic";

export default function DemoWorkspace() {
  return <Workspace guest sample canSignIn={hasPublicConfig()} />;
}
