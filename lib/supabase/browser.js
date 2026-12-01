import { createBrowserClient } from "@supabase/ssr";
import { publicConfig } from "./config.js";

export function createBrowserSupabase() {
  const { url, key } = publicConfig();
  return createBrowserClient(url, key);
}
