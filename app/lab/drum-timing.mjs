import maps from "./drum-hits.json" with { type: "json" };

const drums = Object.fromEntries(
  Object.entries(maps).map(([source, map]) => [
    source,
    { ...map, both: [...new Set([...map.kick, ...map.snare])].sort((a, b) => a - b) },
  ]),
);

// Work from the playhead on every draw. Seeking, scrubbing and dropping a
// frame cannot advance a separate beat clock or leave a previous hit latched.
function previousIndex(times, t) {
  let first = 0,
    last = times.length;
  while (first < last) {
    const middle = (first + last) >> 1;
    if (times[middle] <= t) first = middle + 1;
    else last = middle;
  }
  return first - 1;
}

function pulse(times, t, release) {
  const age = t - (times[previousIndex(times, t)] ?? -Infinity);
  // Hold the attack for one preview frame before a short release.
  return Math.max(0, 1 - Math.max(0, age - 0.034) / release) ** 2;
}

export function drumMotion(source, t, bandBass = 0) {
  const map = drums[source];
  if (!map) return null;
  const kick = pulse(map.kick, t, 0.23);
  const snare = pulse(map.snare, t, 0.14);
  const attack = Math.max(kick, snare);
  // On Save Point the character lands on a drum instead of a fixed interval
  // after one. A short pair of hits gets a smaller, complete jump.
  const index = previousIndex(map.both, t);
  const next = map.both[index + 1] ?? Infinity;
  // Leave two frames of ground contact even on fast kick/snare pairs.
  const span = Math.min(0.36, next - (map.both[index] ?? 0) - 0.08);
  const phase = Math.min(1, (next - t) / span);
  return {
    bass: 0.2 * bandBass + 0.8 * kick,
    attack,
    impact: attack,
    kick,
    snare,
    // Whole numbers are landings, the fraction is travel to the next pad.
    footing: index + 1 + (1 - phase),
    landing: attack,
    jumpHeight: (span / 0.36) * 4 * phase * (1 - phase),
  };
}

// Cut only to a measured onset near the edit, leaving quiet gaps untouched.
export function snapDrum(source, target, kind = "both", min = 0, max = Infinity) {
  const times = drums[source]?.[kind];
  if (!times) return target;
  let best = target,
    distance = 0.65;
  for (const at of times) {
    if (at < min || at > max || Math.abs(target - at) >= distance) continue;
    best = at;
    distance = Math.abs(target - at);
  }
  return best;
}

export function shotCuts(config, duration) {
  const [a, b] = config.cutTimes ?? [5, 11];
  if (config.snapTo === "free") return [a, b];
  const first = snapDrum(config.source, a, config.snapTo, 0.15, b - 0.15);
  return [first, snapDrum(config.source, b, config.snapTo, first + 0.15, duration - 0.15)];
}
