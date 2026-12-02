// PostgreSQL bytea travels over PostgREST as a hex string.
const prefix = "data:image/jpeg;base64,";
export function profileImageBytes(value) {
  return value
    ? "\\x" + Buffer.from(value.slice(prefix.length), "base64").toString("hex")
    : null;
}
export function profileImageUrl(bytes) {
  return bytes
    ? prefix + Buffer.from(bytes.slice(2), "hex").toString("base64")
    : null;
}
