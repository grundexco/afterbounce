export const sampleProjectId = "c834ff13-1bf0-426e-9649-b26bf40c7916";
export const sampleTrackId = "c834ff13-1bf0-426e-9649-b26bf40c7917";
export const melodyId = "c834ff13-1bf0-426e-9649-b26bf40c7921";
export const percussionId = "c834ff13-1bf0-426e-9649-b26bf40c7922";

// These are the two public excerpts. Their common entrance is 16 s later
// on the full, private recordings. Turn down only the louder print.
export const entrance = 3.71;
export const reviewMixes = [
  { id: melodyId, label: "Melody", url: "/lab-audio/melody.mp3", trim: 1 },
  { id: percussionId, label: "Percussion", url: "/lab-audio/percussion.mp3", trim: 10 ** (-16.8 / 20) },
];

export function sampleProducerPath(mix, note) {
  return "/demo/workspace?" + new URLSearchParams({ project: sampleProjectId, track: sampleTrackId, mix, note });
}
