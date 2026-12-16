export function nextProjectName(folders) {
  const names = new Set(folders.map((p) => p.name.trim().toLowerCase()));
  for (let i = 0; ; i++) {
    const name = "New project" + (i ? " " + i : "");
    if (!names.has(name.toLowerCase())) return name;
  }
}
export function titleFromFilename(name) {
  const original = name
    .replace(/\.[^.]+$/, "")
    .replace(/_/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  const cleaned = original
    .replace(/(?:^|\s)@[^\s]+/g, " ")
    .replace(/\b\d{2,3}(?:\.\d+)?\s*bpm\b/gi, " ")
    .replace(/[()[\]]{2}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const bits = cleaned
    .split(/\s+[–—-]\s+|\s*[|•]\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
  const beat = /\b(?:type\s*beat|instrumental|prod\.?\s+by)\b/i;
  const quoted = cleaned.match(/["“]([^"”]+)["”]/);
  const specific =
    bits.length > 1 &&
    (cleaned !== original || beat.test(cleaned)) &&
    [...bits].reverse().find((t) => !beat.test(t) && /[\p{L}\d]/u.test(t));
  return (
    quoted?.[1] ||
    specific ||
    cleaned ||
    original ||
    "Untitled track"
  ).slice(0, 200);
}
