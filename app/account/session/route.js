import { verifiedAccount } from "../../../lib/supabase/account-owner.js";

function reply(error, status = 400) {
  return Response.json(error ? { error } : {}, {
    status: error ? status : 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if (
    origin &&
    (!URL.canParse(origin) ||
      new URL(origin).host !== request.headers.get("host"))
  )
    return reply("Request origin not allowed.", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply("A JSON request is required.", 415);

  const change = await request.json().catch(() => null);
  if (!change || typeof change.accountId !== "string")
    return reply("Choose a signed-in account.");
  const session = await verifiedAccount(change.accountId);
  if (session.error) return reply(session.error, session.status);

  if (change.action === "others") {
    const { error } = await session.auth.signOut({ scope: "others" });
    return reply(
      error ? "Other sessions could not be ended. Try signing in again." : null,
    );
  }
  if (change.action === "signout") {
    const { error } = await session.auth.signOut({ scope: "local" });
    return reply(error ? "Couldn’t sign out. Try again." : null);
  }
  if (change.action === "name") {
    const name = typeof change.value === "string" ? change.value.trim() : "";
    // A legacy name may be longer than the limit for a new name.
    if (name && name === session.user.user_metadata?.display_name)
      return reply(null);
    if (!name || name.length > 60)
      return reply("Enter a producer name between 1 and 60 characters.");
    const { error } = await session.auth.updateUser({
      data: { display_name: name },
    });
    return reply(
      error ? "Your producer name couldn’t be saved. Try again." : null,
    );
  }
  if (change.action === "password") {
    if (typeof change.value !== "string" || change.value.length < 8)
      return reply("Use at least 8 characters for your new password.");
    const { error } = await session.auth.updateUser({ password: change.value });
    return reply(
      error ? error.message || "Your password could not be updated." : null,
    );
  }
  return reply("Unknown account action.");
}
