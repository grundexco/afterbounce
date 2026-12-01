export function publicConfig() {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

export function isHostedMode() {
  const { url, key } = publicConfig();
  return Boolean(
    process.env.AFTERBOUNCE_MODE === "hosted" ||
      process.env.VERCEL === "1" ||
      url ||
      key,
  );
}

export function hasPublicConfig() {
  const { url, key } = publicConfig();
  return Boolean(url && key);
}
