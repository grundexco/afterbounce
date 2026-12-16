import waveforms from "../../lib/demo-peaks.json" with { type: "json" };
import { sketches } from "../../lib/demo-catalog.mjs";
import {
  story,
  featureTitle,
  demoAlbum,
  sessionDate,
} from "../../lib/session-story.mjs";
import { sampleTrackId, sampleProjectId } from "../../lib/sample-review.mjs";
import { scanAudioFile } from "../../lib/audio-scan.js";
import { appendComment } from "../../lib/comment-threads.mjs";
import { uploadMetadata } from "../../lib/hosted-validation.mjs";
import {
  checkProjectOrder,
  projectOrderFields,
} from "../../lib/project-order.mjs";

// An isolated, page-lifetime library. Never pass guest files to fetch, browser
// storage, or the signed-in upload path. A reload creates an entirely new store.
export function temporaryLibrary(withSample) {
  const projects = withSample
    ? [
        {
          id: sampleProjectId,
          name: demoAlbum,
          genre: "Hip-hop",
          track_ids: [sampleTrackId],
        },
      ]
    : [];
  const tracks = withSample
    ? [
        {
          id: sampleTrackId,
          title: featureTitle,
          tags: "Hip-hop, Instrumental",
          share_token: null,
          approved_version_id: null,
          current_version_id: story.at(-1).id,
          versions: story
            .map((v, i) => ({
              ...v,
              track_id: sampleTrackId,
              comments: [],
              visualizers: [],
              duration: 20,
              bpm: 61,
              created_at: sessionDate(i),
              filename: v.label + (i < 2 ? ".mp3" : ".wav"),
            }))
            .reverse(),
        },
      ]
    : [];
  if (withSample) {
    projects.push(
      {
        id: "demo-morning",
        name: "Daylight Tapes",
        genre: "Country",
        track_ids: [],
      },
      { id: "demo-club", name: "Night Service", genre: "House", track_ids: [] },
    );
    sketches.forEach(({ title, tag, key, bpm, album, takes }, i) => {
      const id = "sketch-" + i;
      projects[album].track_ids.push(id);
      const versions = takes
        .map((take, j) => ({
          id: id + "-v" + (j + 1),
          track_id: id,
          label: take.label,
          sketch: i,
          take: j,
          url: "/demo/audio/loop-" + i + "-v" + (j + 1),
          peaks: waveforms[i][j],
          duration: Math.round((24000 * 32 * 60) / bpm) / 24000,
          bpm,
          musical_key: key,
          created_at: sessionDate(j),
          comments: [],
          visualizers: [],
          trim: 1,
          filename: title + " - " + take.label + ".wav",
        }))
        .reverse();
      tracks.push({
        id,
        title,
        tags: tag,
        share_token: null,
        approved_version_id: null,
        current_version_id: versions[0].id,
        versions,
      });
    });
  }
  // The scripted exchange and new replies share the same temporary thread.
  // Keep examples separate from user notes and revision pickers.
  if (withSample) {
    for (const mix of tracks.flatMap((track) => track.versions)) {
      const step = sketches[mix.sketch]?.takes[mix.take] ?? mix;
      const index = mix.take ?? story.findIndex((v) => v.id === mix.id);
      const id = "example-" + mix.id;
      mix.example = {
        id,
        version_id: mix.id,
        time: step.time,
        author: step.guest,
        body: step.idea,
        resolved: false,
        created_at: sessionDate(index, true),
        replies: [
          {
            id: id + "-response",
            reply_to: id,
            version_id: mix.id,
            time: step.time,
            author: "Michelangelo",
            body: step.reply,
            example: true,
            created_at: new Date(
              Date.parse(sessionDate(index, true)) + 600000,
            ).toISOString(),
          },
        ],
      };
    }
  }
  const uuid = () => crypto.randomUUID();
  const now = () => new Date().toISOString();
  const urls = new Set();
  function move(id, project) {
    for (const p of projects) p.track_ids = p.track_ids.filter((t) => t !== id);
    if (project) project.track_ids.push(id);
  }
  async function request(path, method = "GET", data = {}) {
    const [kind, id, sub, member] = path.split("/");
    if (method === "GET" && (kind === "projects" || kind === "library"))
      return structuredClone(kind === "projects" ? projects : tracks);
    if (kind === "projects") {
      const p = projects.find((p) => p.id === id);
      if (!id && method === "POST") {
        const fresh = { id: uuid(), name: data.name, track_ids: [] };
        projects.unshift(fresh);
        return fresh;
      }
      if (p && method === "PATCH") {
        p.name = data.name;
        return p;
      }
      if (p && sub === "tracks") {
        move(member, method === "PUT" ? p : null);
        return p;
      }
      if (p && sub === "order") {
        const fields = projectOrderFields(data);
        checkProjectOrder(p.track_ids, fields);
        p.track_ids = fields.track_ids;
        return p;
      }
    }
    if (kind === "upload") {
      const file = data.get("file"),
        fields = Object.fromEntries(data);
      const { duration, peaks } = await scanAudioFile(file);
      const details = uploadMetadata({
        ...fields,
        duration,
        peaks,
        filename: file.name,
        size: file.size,
      });
      let t = tracks.find((t) => t.id === fields.trackId);
      if (!t) {
        t = {
          id: uuid(),
          title: details.title,
          tags: details.tags,
          versions: [],
          share_token: null,
          approved_version_id: null,
        };
        tracks.unshift(t);
        move(
          t.id,
          projects.find((p) => p.id === fields.projectId),
        );
      }
      const url = URL.createObjectURL(file);
      urls.add(url);
      const mix = {
        ...details,
        id: uuid(),
        url,
        track_id: t.id,
        created_at: now(),
        comments: [],
        visualizers: [],
        label: details.label || "Version " + (t.versions.length + 1),
      };
      t.versions.unshift(mix);
      t.current_version_id = mix.id;
      return structuredClone(t);
    }
    if (kind === "tracks") {
      const t = tracks.find((t) => t.id === id);
      if (sub === "approval") t.approved_version_id = data.version_id;
      else {
        if (typeof data.title === "string") t.title = data.title;
        if (typeof data.tags === "string") t.tags = data.tags;
      }
      return t;
    }
    const mixes = tracks.flatMap((t) => t.versions);
    if (kind === "versions" && method === "PATCH") {
      const v = mixes.find((m) => m.id === id);
      for (const key of ["bpm", "musical_key","change_note"])
        if (Object.hasOwn(data, key)) v[key] = data[key];
      return v;
    }
    if (kind === "versions" && sub === "comments") {
      const v = mixes.find((m) => m.id === id);
      return appendComment(v, data, now());
    }
    if (kind === "comments") {
      const note = mixes.flatMap((m) => m.comments).find((n) => n.id === id);
      note.resolved = data.resolved;
      return note;
    }
    throw new Error("That action needs an account.");
  }
  return {
    request,
    release() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    },
  };
}
