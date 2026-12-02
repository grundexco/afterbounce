const utf8 = new TextDecoder();
const latin = new TextDecoder("windows-1252");
const names = { TIT2: "title", TBPM: "bpm", TKEY: "musical_key", TMOO: "mood" };
const namedFields = {
  TITLE: "title",
  BPM: "bpm",
  TEMPO: "bpm",
  KEY: "musical_key",
  INITIALKEY: "musical_key",
  MOOD: "mood",
};
function fieldAlias(description) {
  return namedFields[description.trim().replace(/[ _-]/g, "").toUpperCase()];
}
const clean = (value) => value.replace(/[\u0000-\u001f]+/g, " ").trim();
export function fileTitle(name) {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/_/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200) || "Untitled track"
  );
}

function decodeText(enc, content, inheritedBigEndian = false) {
  if (enc === 0) return latin.decode(content);
  if (enc === 3) return utf8.decode(content);
  if (enc === 1 || enc === 2) {
    const littleMark = content[0] === 0xff && content[1] === 0xfe;
    const bigMark = content[0] === 0xfe && content[1] === 0xff;
    const bigEndian =
      enc === 2 || bigMark || (!littleMark && inheritedBigEndian);
    return new TextDecoder(bigEndian ? "utf-16be" : "utf-16le").decode(content);
  }
  return "";
}

function userTextFrame(bytes) {
  const encoding = bytes[0],
    width = encoding === 1 || encoding === 2 ? 2 : 1;
  // TXXX separates descriptor and value with an encoding-width null terminator.
  for (let pos = 1; pos + width <= bytes.length; pos += width) {
    if (bytes[pos] || (width === 2 && bytes[pos + 1])) continue;
    const descriptor = bytes.subarray(1, pos);
    const name = fieldAlias(decodeText(encoding, descriptor));
    if (!name) return;
    const bigEndian = descriptor[0] === 0xfe && descriptor[1] === 0xff;
    return {
      name,
      value: decodeText(encoding, bytes.subarray(pos + width), bigEndian),
    };
  }
}

export function readAudioTags(buffer) {
  const bytes = new Uint8Array(buffer),
    view = new DataView(buffer),
    tags = {};
  const str = (i, n) => latin.decode(bytes.subarray(i, i + n));
  const u32 = (i, little = false) => view.getUint32(i, little);
  const syncSize = (i) =>
    (bytes[i] << 21) +
    (bytes[i + 1] << 14) +
    (bytes[i + 2] << 7) +
    bytes[i + 3];
  function set(name, value) {
    if (!name) return;
    const parsed = clean(value);
    if (name === "bpm") {
      const bpm = Number(parsed);
      if (bpm >= 20 && bpm <= 300) tags.bpm = Math.round(bpm * 10) / 10;
    } else if (parsed) {
      const limit = name === "title" ? 200 : name === "mood" ? 40 : 16;
      tags[name] = parsed.slice(0, limit);
    }
  }
  if (
    bytes.length >= 10 &&
    str(0, 3) === "ID3" &&
    [3, 4].includes(bytes[3]) &&
    !(bytes[5] & 0xc0)
  ) {
    const end = Math.min(bytes.length, 10 + syncSize(6));
    for (let pos = 10; pos + 10 <= end; ) {
      const id = str(pos, 4),
        size = bytes[3] === 4 ? syncSize(pos + 4) : u32(pos + 4);
      if (size <= 0 || pos + 10 + size > end) break;
      if (
        (names[id] || id === "TXXX") &&
        size <= 8192 &&
        bytes[pos + 9] === 0
      ) {
        const data = bytes.subarray(pos + 10, pos + 10 + size);
        if (id === "TXXX") {
          const alias = userTextFrame(data);
          if (alias && !Object.hasOwn(tags, alias.name))
            set(alias.name, alias.value);
        } else {
          // Native frames take precedence in either on-disk order.
          set(names[id], decodeText(data[0], data.subarray(1)));
        }
      }
      pos += 10 + size;
    }
  }
  if (str(0, 4) === "RIFF" && str(8, 4) === "WAVE") {
    for (let pos = 12; pos + 8 <= bytes.length; ) {
      const size = u32(pos + 4, true),
        end = pos + 8 + size;
      if (end > bytes.length) break;
      if (str(pos, 4) === "LIST" && str(pos + 8, 4) === "INFO") {
        for (let at = pos + 12; at + 8 <= end; ) {
          const n = u32(at + 4, true);
          if (at + 8 + n > end) break;
          if (str(at, 4) === "INAM" && n <= 8192)
            set("title", utf8.decode(bytes.subarray(at + 8, at + 8 + n)));
          at += 8 + n + (n % 2);
        }
      }
      pos = end + (size % 2);
    }
  }
  function comments(pos, end) {
    if (pos + 4 > end) return;
    pos += 4 + u32(pos, true);
    if (pos + 4 > end) return;
    const count = u32(pos, true);
    pos += 4;
    for (let i = 0; i < Math.min(count, 256) && pos + 4 <= end; i++) {
      const size = u32(pos, true);
      pos += 4;
      if (pos + size > end) break;
      if (size <= 8192) {
        const value = utf8.decode(bytes.subarray(pos, pos + size)),
          sep = value.indexOf("=");
        if (sep > 0) set(fieldAlias(value.slice(0, sep)), value.slice(sep + 1));
      }
      pos += size;
    }
  }
  if (str(0, 4) === "fLaC") {
    for (let pos = 4; pos + 4 <= bytes.length; ) {
      const flag = bytes[pos],
        size = bytes[pos + 1] * 65536 + bytes[pos + 2] * 256 + bytes[pos + 3];
      const end = pos + 4 + size;
      if (end > bytes.length) break;
      if ((flag & 127) === 4) comments(pos + 4, end);
      if (flag & 128) break;
      pos = end;
    }
  }
  if (str(0, 4) === "OggS") {
    for (
      let pos = 0;
      pos + 27 <= bytes.length && pos < 131072 && str(pos, 4) === "OggS";

    ) {
      const segments = bytes[pos + 26],
        start = pos + 27 + segments;
      let end = start;
      for (let i = pos + 27; i < start && i < bytes.length; i++)
        end += bytes[i];
      if (end > bytes.length) break;
      if (bytes[start] === 3 && str(start + 1, 6) === "vorbis")
        comments(start + 7, end);
      if (str(start, 8) === "OpusTags") comments(start + 8, end);
      pos = end;
    }
  }
  if (str(4, 4) === "ftyp") {
    const containers = new Set([
      "moov",
      "udta",
      "meta",
      "ilst",
      "trak",
      "mdia",
      "©nam",
      "tmpo",
    ]);
    function atoms(start, end, parent, depth) {
      if (depth > 8) return;
      for (let pos = start; pos + 8 <= end; ) {
        const size = u32(pos),
          type = str(pos + 4, 4);
        if (size < 8 || pos + size > end) break;
        if (containers.has(type))
          atoms(pos + (type === "meta" ? 12 : 8), pos + size, type, depth + 1);
        if (type === "hdlr" && size >= 20 && str(pos + 16, 4) === "vide")
          tags.hasVideo = true;
        if (type === "data" && size >= 16 && size <= 8192) {
          if (parent === "©nam")
            set("title", utf8.decode(bytes.subarray(pos + 16, pos + size)));
          if (parent === "tmpo" && size === 18)
            set("bpm", String(view.getUint16(pos + 16)));
        }
        pos += size;
      }
    }
    atoms(0, bytes.length, "", 0);
  }
  return tags;
}

export function splitMood(tags = "") {
  const parts = tags
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const entry = parts.find((value) => /^Mood:\s*/i.test(value));
  return {
    mood: entry?.replace(/^Mood:\s*/i, "") || "",
    tags: parts.filter((value) => !/^Mood:\s*/i.test(value)).join(", "),
  };
}

export function withMood(tags, mood) {
  const tagList = splitMood(tags).tags;
  return [tagList, mood.trim() ? "Mood: " + mood.trim().replace(/,/g, " ") : ""]
    .filter(Boolean)
    .join(", ");
}
