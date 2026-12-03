import { useMemo } from "react";
import { preciseTime } from "../../lib/hook-range";

export default function WaveformSeek({ peaks, duration, step, time, descriptionId, label, onChange, disabled }) {
  const waveform = useMemo(() => peaks?.map((peak, index) => {
    const height = Math.max(0.75, Math.min(1, peak) * 16);
    return "M" + (index + 0.5) + " " + (17 - height) + "v" + (height * 2);
  }).join(" "), [peaks]);
  return (
    <label className="sheet-player-wave">
      <svg viewBox={"0 0 " + (peaks?.length || 1) + " 34"} preserveAspectRatio="none" aria-hidden="true">
        <path d={waveform} />
        <path d={waveform} className="sheet-player-wave-played" />
      </svg>
      <input type="range" min="0" max={duration} step={step} value={time}
        aria-describedby={descriptionId} aria-label={label}
        aria-valuetext={preciseTime(time) + " of " + preciseTime(duration)}
        onChange={onChange} disabled={disabled} />
    </label>
  );
}
