import { unavailableStorage, unavailable } from "./private-rooms.mjs";
const name = "afterbounce-private-links";
const options = {
  contentType: "application/json",
  cacheControl: "0",
  upsert: false,
};
// Service client only. Do not modify the audio bucket or depend on a public
// storage policy. The first explicit create provisions an isolated private bucket.
export function roomStorage(db) {
  const bucket = db.storage.from(name);
  async function verify(create = false) {
    let { data, error } = await db.storage.getBucket(name);
    if (!data && !/not found/i.test(error?.message || ""))
      throw unavailableStorage();
    if (!data && create) {
      await db.storage.createBucket(name, {
        public: false,
        fileSizeLimit: 65536,
        allowedMimeTypes: ["application/json"],
      });
      ({ data } = await db.storage.getBucket(name));
      if (!data) throw unavailableStorage();
    }
    if (data && data.public !== false) throw unavailableStorage();
    return !!data;
  }
  return {
    async list(folder) {
      if (!(await verify())) return [];
      const { data, error } = await bucket.list(folder, {
        limit: 101,
        sortBy: { column: "created_at", order: "desc" },
      });
      if (error) throw unavailableStorage();
      return data
        .filter((item) => item.name.endsWith(".json"))
        .map((item) => folder + "/" + item.name);
    },
    async read(path) {
      const { data, error } = await bucket.download(
        path,
        { cacheNonce: crypto.randomUUID() },
        { cache: "no-store" },
      );
      if (error) {
        if (
          /not found|does not exist/i.test(error.message) ||
          Number(error.statusCode) === 404
        )
          throw unavailable();
        throw unavailableStorage();
      }
      return JSON.parse(await data.text());
    },
    async write(path, doc, mode = "create") {
      if (!(await verify(true))) throw unavailableStorage();
      const { error } = await bucket.upload(
        path,
        Buffer.from(JSON.stringify(doc)),
        { ...options, upsert: mode === "metrics" },
      );
      if (error) throw unavailableStorage();
    },
    async remove(path) {
      const { error } = await bucket.remove([path]);
      if (error) throw unavailableStorage();
    },
  };
}
export async function localRoomStorage(dir) {
  const fs = await import("node:fs/promises"),
    base = dir + "/private-links/";
  return {
    async list(folder) {
      try {
        return (await fs.readdir(base + folder))
          .filter((f) => f.endsWith(".json"))
          .map((f) => folder + "/" + f);
      } catch (e) {
        if (e.code === "ENOENT") return [];
        throw unavailableStorage();
      }
    },
    async read(path) {
      try {
        return JSON.parse(await fs.readFile(base + path, "utf8"));
      } catch {
        throw unavailable();
      }
    },
    async write(path, doc, mode) {
      await fs.mkdir(base + path.slice(0, path.lastIndexOf("/")), {
        recursive: true,
        mode: 0o700,
      });
      await fs.writeFile(base + path, JSON.stringify(doc), {
        flag: mode === "metrics" ? "w" : "wx",
        mode: 0o600,
      });
    },
    async remove(path) {
      await fs.unlink(base + path);
    },
  };
}
