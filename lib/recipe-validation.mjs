import { titleFaces } from "./visualizer-titles.mjs";
import { visualizerStyles } from "./visualizer-styles.mjs";

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function visualizerText(value, label, max, required = false) {
  if (typeof value !== "string" || value.length > max)
    throw new AppError(`${label} must be text up to ${max} characters.`);
  const text = value.trim();
  if (required && !text) throw new AppError(`Add a ${label.toLowerCase()}.`);
  return text;
}

export function validateVisualizer(version, fields) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields))
    throw new AppError("Provide visualizer settings.");
  if (fields.version_id !== undefined && fields.version_id !== version.id)
    throw new AppError("A visualizer stays attached to its original mix.");
  const { start, end, settings } = fields;
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end > version.duration ||
    end - start + 1e-9 < Math.min(0.5, version.duration) ||
    end - start > 600
  )
    throw new AppError(
      "Choose a hook within this mix, at least half a second long (or the whole mix if shorter).",
    );
  if (!settings || typeof settings !== "object" || Array.isArray(settings))
    throw new AppError("Provide visualizer settings.");
  const choices = {
    style: Object.keys(visualizerStyles),
    palette: ["sage", "ember", "ice", "mono", "fluoro"],
    aspect: ["9:16", "1:1", "16:9"],
  };
  for (const [key, values] of Object.entries(choices))
    if (!values.includes(settings[key]))
      throw new AppError(`Choose a supported visualizer ${key}.`);
  if (
    typeof settings.intensity !== "number" ||
    !Number.isFinite(settings.intensity) ||
    settings.intensity < 0 ||
    settings.intensity > 1
  )
    throw new AppError("Motion intensity must be between 0 and 1.");
  let musicInfo;
  if (settings.musicInfo !== undefined) {
    const info=settings.musicInfo;
    if (!info || typeof info.showBpm!=="boolean" || typeof info.showKey!=="boolean")
      throw new AppError("Choose which musical details to show.");
    const validTempo=Number.isFinite(info.bpm) && info.bpm>=20 && info.bpm<=300;
    if (info.showBpm && !validTempo)
      throw new AppError("Enter a tempo from 20 to 300 BPM, or switch off Show BPM.");
    musicInfo={showBpm:info.showBpm,showKey:info.showKey,bpm:validTempo ? info.bpm : null,
      key:visualizerText(info.key,"Musical key",16,info.showKey)};
  }
  if (settings.font !== undefined && (typeof settings.font !== "string" || !Object.hasOwn(titleFaces, settings.font)))
    throw new AppError("Choose a supported title font.");
  if (settings.edgeToEdge !== undefined && typeof settings.edgeToEdge !== "boolean")
    throw new AppError("Choose whether the artwork fills the frame.");
  if (settings.response !== undefined && !["dynamic", "classic"].includes(settings.response))
    throw new AppError("Choose a supported audio response.");
  if (typeof settings.showTitle !== "boolean")
    throw new AppError("Choose whether to display the title.");
  return {
    name: visualizerText(fields.name, "Visualizer name", 80, true),
    start,
    end,
    settings: {
      style: settings.style,
      palette: settings.palette,
      aspect: settings.aspect,
      intensity: settings.intensity,
      title: visualizerText(settings.title, "Title", 80),
      subtitle: visualizerText(settings.subtitle, "Subtitle", 100),
      showTitle: settings.showTitle,
      ...(musicInfo ? {musicInfo} : {}),
      ...(settings.font ? { font: settings.font } : {}),
      ...(settings.response ? { response: settings.response } : {}),
      ...(settings.edgeToEdge === undefined ? {} : { edgeToEdge: settings.edgeToEdge }),
    },
  };
}
