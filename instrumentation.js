// Log route templates and error identifiers only. Never log request headers,
// URLs, audio filenames, link credentials, or user-supplied exception messages.
export function onRequestError(error, _request, context) {
  if (
    error?.digest?.startsWith?.("NEXT_REDIRECT") ||
    error?.digest?.startsWith?.("NEXT_HTTP_ERROR_FALLBACK")
  )
    return;
  const digest = String(error?.digest || "");
  console.error(
    JSON.stringify({
      event: "afterbounce.request.error",
      route: context.routePath,
      kind: context.routeType,
      digest: /^[a-f0-9]{1,64}$/i.test(digest) ? digest : undefined,
    }),
  );
}
