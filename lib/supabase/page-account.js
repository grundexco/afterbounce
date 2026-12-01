import { redirect } from "next/navigation";
import { hasPublicConfig, isHostedMode } from "./config.js";
import { requireAccount } from "./server.js";

export async function pageAccount(returnTo) {
  if (!isHostedMode()) return null;
  if (!hasPublicConfig()) redirect("/login");
  try {
    return await requireAccount();
  } catch (error) {
    if (error.status === 401) {
      redirect("/login?next=" + encodeURIComponent(returnTo));
    }
    throw error;
  }
}
