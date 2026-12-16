export const contactKey = (owner) => "afterbounce.contact." + owner;
export const signOutEvent = "afterbounce.accountSignedOut";

export async function changeAccount(accountId, action, value) {
  const response = await fetch("/account/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accountId, action, value }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(
      result.error || "Your account couldn’t be updated. Try again.",
    );
  }
  if (action === "signout") {
    try { sessionStorage.removeItem(contactKey(accountId)); } catch {}
    // The request clears the session cookie. Other player tabs should close immediately.
    try {
      localStorage.setItem(
        signOutEvent,
        JSON.stringify({ accountId, at: Date.now() }),
      );
      localStorage.removeItem(signOutEvent);
    } catch {
      // PrivateSession checks the session again when a tab regains focus.
    }
  }
}
