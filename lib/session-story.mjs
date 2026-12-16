import { reviewMixes } from "./sample-review.mjs";
import peaks from "./opening-peaks.json" with { type: "json" };

// Matched 20-second openings at about −18 LUFS. Older guest sessions keep
// their original excerpts and cues in sample-review and demo-master.
export const arrangementId = "c834ff13-1bf0-426e-9649-b26bf40c7918";
export const masterId = "c834ff13-1bf0-426e-9649-b26bf40c7919";
export const featureTitle = "Side Street";
export const demoAlbum = "After Hours";
export function sessionDate(index, comment = false) {
  const dates = [
    "2026-12-07T18:22:00Z",
    "2026-12-08T22:16:00Z",
    "2026-12-10T20:34:00Z",
    "2026-12-11T23:08:00Z",
  ];
  return new Date(
    Date.parse(dates[index]) + (comment ? 42 * 60000 : 0),
  ).toISOString();
}
export function sessionStamp(index, comment = false) {
  // Use the same punctuation in Node and browsers with different ICU data.
  const parts = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Los_Angeles",
  }).formatToParts(new Date(sessionDate(index, comment)));
  const { weekday, month, day, year, hour, minute, dayPeriod } =
    Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [
    weekday + ",",
    month,
    day + ",",
    year + " ·",
    hour + ":" + minute,
    dayPeriod,
    "PT",
  ].join(" ");
}
export const story = [
  {
    ...reviewMixes[0],
    label: "Melody",
    day: "Monday",
    color: "#ffbf87",
    peaks: peaks.melody,
    url: "/opening/lab-audio/melody.mp3",
    artist: "Found this little melody last night. Where would you take it?",
    guest: "June Park",
    time: 3.71,
    idea: "Try a bass line under that second phrase. A little percussion could carry it.",
    reply: "I tucked a bass underneath and left room for the drums.",
  },
  {
    ...reviewMixes[1],
    label: "Bass & percussion",
    day: "Tuesday",
    color: "#e3ef85",
    peaks: peaks.percussion,
    url: "/opening/lab-audio/percussion.mp3",
    trim: 1,
    artist: "Added a bass line and a little percussion.",
    guest: "Sol Vega",
    time: 6.2,
    idea: "I can hear a kick playing off the bass here. Give it some bounce.",
    reply: "Put a drum pattern behind it. Listen to the next take.",
  },
  {
    id: arrangementId,
    label: "Drum arrangement",
    day: "Thursday",
    color: "#dcbbfc",
    peaks: peaks.original,
    url: "/demo/audio/original?edition=opening",
    trim: 1,
    artist: "The drums come straight in. Does the opening work?",
    guest: "June Park",
    time: 0,
    idea: "Could you ease into the drums? Give the first hit a little space.",
    reply: "I faded the intro in. Try the first three seconds of the master.",
  },
  {
    id: masterId,
    label: "Final master",
    day: "Friday",
    color: "#a9e6c7",
    peaks: peaks.revision,
    url: "/demo/audio/revision?edition=opening",
    trim: 1,
    artist: "I gave the intro a slower build for the master.",
    guest: "Sol Vega",
    time: 0,
    idea: "That swell into the drums makes the first bar feel bigger.",
    reply: "Keeping this one. Thanks for listening.",
  },
];
export const storyIndex = (id) => story.findIndex((mix) => mix.id === id);
