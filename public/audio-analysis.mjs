// Audio is decoded at a reduced rate for analysis only. Keep the original upload intact.
const names = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const profiles = [
  [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
];
const mean = (values) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

function tempoFromEnvelope(envelope, framesPerSecond) {
  if (envelope.length < framesPerSecond * 3) return null;
  // Correlate increases in short-window energy across three frequency bands.
  const center = mean(envelope);
  const variance = envelope.reduce((sum, n) => sum + (n - center) ** 2, 0);
  if (variance < 1e-6) return null;
  const correlations = [];
  const low = Math.floor((60 * framesPerSecond) / 190);
  const high = Math.ceil((60 * framesPerSecond) / 60);
  for (let lag = low - 1; lag <= (high + 1) * 4 + 2; lag++) {
    let sum = 0;
    for (let i = lag; i < envelope.length; i++)
      sum += (envelope[i] - center) * (envelope[i - lag] - center);
    correlations[lag] = sum / variance;
  }
  // A syncopated accent can repeat at a competing interval for a single beat.
  // Test each pulse over a four-beat span, allowing for fractional-frame periods.
  const scores = [];
  for (let lag = low - 1; lag <= high + 1; lag++) {
    let score = correlations[lag];
    for (let beat = 2; beat <= 4; beat++) {
      const offset = lag * beat,
        radius = Math.ceil(beat / 2);
      let repeat = 0;
      for (let frame = offset - radius; frame <= offset + radius; frame++)
        repeat = Math.max(repeat, correlations[frame]);
      score += repeat / beat;
    }
    scores[lag] = score;
  }
  let best = 0;
  for (let lag = low; lag <= high; lag++) {
    if (
      correlations[lag] < 0.16 ||
      scores[lag] < scores[lag - 1] ||
      scores[lag] < scores[lag + 1]
    )
      continue;
    // For equally supported multiples, prefer the faster audible pulse.
    if (!best || scores[lag] > scores[best] * 1.1) best = lag;
  }
  if (!best) return null;
  // A beat and every other beat often correlate almost equally well. Recover
  // the subdivision only when its own onset peak strongly supports that pulse.
  const half = Math.round(best / 2);
  if (
    half >= low &&
    correlations[half] >= 0.16 &&
    scores[half] >= 0.82 * scores[best] &&
    scores[half] >= scores[half - 1] &&
    scores[half] >= scores[half + 1]
  )
    best = half;
  const curvature = scores[best - 1] - 2 * scores[best] + scores[best + 1];
  const offset = curvature
    ? (scores[best - 1] - scores[best + 1]) / (2 * curvature)
    : 0;
  return Math.round((60 * framesPerSecond) / (best + offset));
}

// Hann-windowed radix-2 FFT. Only a bounded number of windows is needed for a key estimate.
export function spectrum(samples, start, window, real, imag) {
  const n = window.length;
  imag.fill(0);
  for (let i = 0, j = 0; i < n; i++) {
    real[j] = samples[start + i] * window[i];
    let bit = n >> 1;
    while (bit && j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2,
      angle = (-2 * Math.PI) / size;
    const stepR = Math.cos(angle),
      stepI = Math.sin(angle);
    for (let i = 0; i < n; i += size) {
      let wr = 1,
        wi = 0;
      for (let j = i; j < i + half; j++) {
        const k = j + half;
        const r = wr * real[k] - wi * imag[k],
          v = wr * imag[k] + wi * real[k];
        real[k] = real[j] - r;
        imag[k] = imag[j] - v;
        real[j] += r;
        imag[j] += v;
        const next = wr * stepR - wi * stepI;
        wi = wr * stepI + wi * stepR;
        wr = next;
      }
    }
  }
  for (let i = 0; i < n / 2; i++) real[i] = Math.hypot(real[i], imag[i]);
}

function detectKey(samples, rate) {
  const size = 4096,
    count = Math.min(96, Math.floor(samples.length / size));
  if (count < 3) return "";
  const window = Float64Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)),
  );
  const real = new Float64Array(size),
    imag = new Float64Array(size),
    chroma = new Float64Array(12);
  const low = Math.ceil((55 * size) / rate),
    high = Math.min(size / 2 - 2, Math.floor((2000 * size) / rate));
  for (let w = 0; w < count; w++) {
    spectrum(
      samples,
      Math.floor((w / (count - 1)) * (samples.length - size)),
      window,
      real,
      imag,
    );
    let peak = 0;
    for (let k = low; k <= high; k++) peak = Math.max(peak, real[k]);
    if (peak < 0.08) continue;
    for (let k = low; k <= high; k++) {
      const m = real[k],
        left = real[k - 1],
        right = real[k + 1];
      if (m < peak * 0.12 || m <= left || m < right) continue;
      const bin = k + (left - right) / (2 * (left - 2 * m + right));
      const pitch = 69 + 12 * Math.log2((bin * rate) / (size * 440));
      if (Math.abs(pitch - Math.round(pitch)) > 0.36) continue;
      chroma[Math.round(pitch) % 12] += m / peak;
    }
  }
  const peak = Math.max(...chroma);
  if (!peak || chroma.filter((x) => x > peak * 0.16).length < 3) return "";
  const center = mean(chroma),
    scores = [];
  for (const [mode, profile] of profiles.entries()) {
    const profileCenter = mean(profile);
    for (let root = 0; root < 12; root++) {
      let dot = 0,
        norms = 0,
        profileNorm = 0;
      for (let j = 0; j < 12; j++) {
        const x = chroma[(root + j) % 12] - center,
          y = profile[j] - profileCenter;
        dot += x * y;
        norms += x * x;
        profileNorm += y * y;
      }
      scores.push({ root, mode, score: dot / Math.sqrt(norms * profileNorm) });
    }
  }
  scores.sort((a, b) => b.score - a.score);
  const [best, next] = scores;
  return best.score >= 0.55 && best.score - next.score >= 0.035
    ? names[best.root] + (best.mode ? " minor" : " major")
    : "";
}

export function analyzeSamples(channels, rate, onStage = () => {}) {
  const peaks = Array(160).fill(0);
  let loudest = channels[0],
    loudestEnergy = 0;
  for (const samples of channels) {
    let energy = 0;
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i],
        bin = Math.floor((i * 160) / samples.length);
      peaks[bin] = Math.max(peaks[bin], Math.abs(sample));
      energy += sample * sample;
    }
    if (energy > loudestEnergy) {
      loudestEnergy = energy;
      loudest = samples;
    }
  }
  const max = Math.max(...peaks, 0.001);
  const result = {
    peaks: peaks.map((p) => Math.round((p / max) * 1000) / 1000),
    bpm: null,
    musical_key: "",
    mood: "",
  };
  if (
    Math.sqrt(loudestEnergy / loudest.length) < 0.001 ||
    loudest.length < 2 * rate
  )
    return result;
  onStage("Finding pulse", 0.5);
  const hop = Math.max(1, Math.round(rate / 100)),
    envelope = [];
  let low = 0,
    previous = 0,
    lastBass = 0,
    lastMid = 0,
    lastHigh = 0;
  // Short frames retain timing detail but chord tones beat against each other
  // inside a frame. Low-pass each band's energy before calculating positive
  // flux, so the tempo estimator follows note attacks instead of interference.
  const histories = Array.from({ length: 3 }, () => new Float64Array(3));
  function smoothBand(energy, band) {
    const stages = histories[band];
    for (let i = 0; i < stages.length; i++) {
      stages[i] += 0.2 * (energy - stages[i]);
      energy = stages[i];
    }
    return Math.log1p((100 * energy) / hop);
  }
  let energy = 0,
    energySum = 0,
    energySquares = 0,
    blocks = 0;
  for (let i = 0; i + hop <= loudest.length; i += hop) {
    let bass = 0,
      mid = 0,
      high = 0;
    for (let j = i; j < i + hop; j++) {
      const sample = loudest[j],
        edge = sample - previous;
      low += 0.08 * (sample - low);
      previous = sample;
      energy += sample * sample;
      bass += low * low;
      mid += (sample - low) ** 2;
      high += edge * edge;
    }
    if ((envelope.length + 1) % 6 === 0) {
      energySum += energy;
      energySquares += energy * energy;
      blocks++;
      energy = 0;
    }
    bass = smoothBand(bass, 0);
    mid = smoothBand(mid, 1);
    high = smoothBand(high, 2);
    envelope.push(
      Math.max(0, bass - lastBass) +
        Math.max(0, mid - lastMid) +
        Math.max(0, high - lastHigh),
    );
    lastBass = bass;
    lastMid = mid;
    lastHigh = high;
  }
  // A sustained chord can have periodic beating without a musical tempo.
  const dynamics = energySum
    ? (energySquares * blocks) / (energySum * energySum) - 1
    : 0;
  if (dynamics > 0.025) result.bpm = tempoFromEnvelope(envelope, rate / hop);
  onStage("Listening for key", 0.8);
  result.musical_key = detectKey(loudest, rate);
  if (result.bpm || result.musical_key) {
    const minor = result.musical_key.endsWith("minor");
    if (result.bpm >= 128) result.mood = minor ? "Intense" : "Energetic";
    else if (result.bpm && result.bpm <= 95)
      result.mood = minor ? "Reflective" : "Laid-back";
    else if (result.musical_key) result.mood = minor ? "Moody" : "Bright";
    else result.mood = result.bpm >= 110 ? "Driving" : "Steady";
  }
  return result;
}
