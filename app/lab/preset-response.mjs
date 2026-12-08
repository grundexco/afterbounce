// Use the same FFT as playback. The master can hold a nearly constant RMS level
// across a snare, so listen for *rises* in separate frequency bands too.
const clamp = (n) => Math.max(0, Math.min(1, n));
export function presetResponse() {
  const levels = new Float32Array(24);
  let previousTime,
    floor = 0,
    decay = 0,
    launch = -1,
    power = 0;
  return (bins, seconds, level) => {
    const dt = seconds - previousTime;
    const reset = previousTime == null || dt < 0 || dt > 0.25;
    previousTime = seconds;
    if (reset) {
      floor = decay = power = 0;
      launch = -1;
    }
    let change = 0;
    let start = 1;
    for (let band = 0; band < levels.length; band++) {
      const end = Math.min(
        bins.length,
        Math.max(start + 1, Math.round(bins.length * 0.65 * ((band + 1) / levels.length) ** 2.3)),
      );
      let sum = 0;
      for (let i = start; i < end; i++) sum += bins[i];
      const next = clamp((sum / Math.max(1, end - start) - 60) / 195);
      const rise = Math.max(0, next - levels[band]);
      change += rise * rise;
      levels[band] = next;
      start = end;
    }
    const flux = Math.sqrt(change / levels.length);
    if (!reset && dt > 0) {
      const strike = clamp((flux - floor * 1.18 - 0.009) * 8.5) * clamp(level * 1.6);
      floor += (flux - floor) * -Math.expm1(-dt / 0.38);
      decay = Math.max(strike, decay * Math.exp(-dt / 0.115));
      if (strike > 0.26 && seconds - launch >= 0.43) {
        launch = seconds;
        power = 0.52 + 0.48 * strike;
      }
    }
    const phase = clamp((seconds - launch) / 0.33);
    return {
      bands: levels,
      impact: decay,
      jumpHeight: power * 4 * phase * (1 - phase),
      landing: power * clamp(1 - Math.abs(seconds - launch - 0.33) / 0.115),
    };
  };
}
