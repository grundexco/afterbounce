import { artistSampleUrl, demoWaveform } from "./demo-master.mjs";
import { reviewMixes } from "./sample-review.mjs";
import overviews from "../app/lab/sample-overviews.json" with { type: "json" };

// These are four already published, aligned excerpts, in recording order.
// Match their integrated levels to the melody so the master never jumps in volume.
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
    peaks: overviews.melody.peaks,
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
    peaks: overviews.percussion.peaks,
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
    peaks: overviews.original.peaks,
    url: artistSampleUrl(false),
    trim: 10 ** (-19.7 / 20),
    artist: "The drums are in. How does the low end feel now?",
    guest: "June Park",
    time: 4.2,
    idea: "That kick feels right. Give the bottom end a little more weight in the master.",
    reply: "Brought it up and polished the top end. The master is ready.",
  },
  {
    id: masterId,
    label: "Final master",
    day: "Friday",
    color: "#a9e6c7",
    peaks: demoWaveform.peaks,
    url: artistSampleUrl(true),
    trim: 10 ** (-20.8 / 20),
    artist: "A final pass on the low end and a little shine on top.",
    guest: "Sol Vega",
    time: 7.1,
    idea: "There it is. You can still hear that first melody through the drums.",
    reply: "Keeping this one. Thanks for listening.",
  },
];
export const storyIndex = (id) => story.findIndex((mix) => mix.id === id);
