// Only trust the user returned by Auth and the verified claims of this session.
export async function needsChallenge(auth, user) {
  if (!user?.factors?.some((f) => f.status === "verified")) return false;
  const { data, error } = await auth.getClaims();
  return (
    !!error || data?.claims?.sub !== user.id || data?.claims?.aal !== "aal2"
  );
}
