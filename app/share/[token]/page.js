import Workspace from "../../workspace";
import { isHostedMode } from "../../../lib/supabase/config.js";

export default async function Page({ params }) {
  const { token } = await params;
  return <Workspace shareToken={token} hosted={isHostedMode()} />;
}
