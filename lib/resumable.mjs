// Supabase Storage accepts signed TUS uploads in 6 MiB chunks. Keep the
// resumable URL in memory, bound to the original File and server ticket.
export const chunkBytes = 6 * 1024 * 1024;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
export async function sendChunks(file, entry, { url, key }, onProgress) {
  const endpoint = new URL("/storage/v1/upload/resumable/sign", url);
  const headers = {
    apikey: key,
    "x-signature": entry.ticket.token,
    "Tus-Resumable": "1.0.0",
  };
  const options = {
    headers,
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal: AbortSignal.timeout(90000),
  };
  if (!entry.location) {
    const info = {
      bucketName: "afterbounce-audio",
      objectName: entry.ticket.path,
      contentType: entry.ticket.mime,
      cacheControl: "0",
    };
    const response = await fetch(endpoint, {
      ...options,
      method: "POST",
      headers: {
        ...headers,
        "Upload-Length": String(file.size),
        "Upload-Metadata": Object.entries(info)
          .map(([k, v]) => k + " " + btoa(v))
          .join(","),
      },
    });
    if ([400, 401, 403, 404, 405, 501].includes(response.status)) return false;
    const target = response.headers.get("Location");
    if (!response.ok || !target)
      throw Error("Could not start the transfer. Retry this file.");
    const location = new URL(target, endpoint);
    if (!location.pathname.startsWith(endpoint.pathname + "/"))
      throw Error("Invalid transfer location.");
    // Keep the signed resume path on the configured storage origin even behind a proxy.
    entry.location = endpoint.origin + location.pathname + location.search;
    entry.offset = 0;
  }
  let failures = 0;
  while (entry.offset < file.size) {
    try {
      if (entry.probe) {
        const head = await fetch(entry.location, {
          ...options,
          method: "HEAD",
          signal: AbortSignal.timeout(15000),
        });
        if (head.status === 404 || head.status === 410) {
          entry.location = null;
          throw Error("Upload expired. Retry to start again.");
        }
        const offset = Number(head.headers.get("upload-offset"));
        if (
          !head.ok ||
          !head.headers.has("upload-offset") ||
          !Number.isInteger(offset) ||
          offset < 0 ||
          offset > file.size
        )
          throw Error();
        entry.offset = offset;
        entry.probe = false;
        if (offset === file.size) break;
      }
      const end = Math.min(file.size, entry.offset + chunkBytes);
      const sent = await fetch(entry.location, {
        ...options,
        method: "PATCH",
        signal: AbortSignal.timeout(120000),
        headers: {
          ...headers,
          "Content-Type": "application/offset+octet-stream",
          "Upload-Offset": String(entry.offset),
        },
        body: file.slice(entry.offset, end),
      });
      if (!sent.ok || Number(sent.headers.get("upload-offset")) !== end)
        throw Error();
      entry.offset = end;
      failures = 0;
      onProgress(end / file.size);
    } catch (e) {
      if (!entry.location) throw e;
      entry.probe = true;
      if (++failures > 2)
        throw Error("Transfer interrupted. Retry to resume this file.");
      await pause(400 * failures);
    }
  }
  return true;
}
