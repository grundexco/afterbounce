import { useEffect, useRef } from "react";
import { drawVisualizer } from "../../lib/visualizer-renderer";

// One reference signal makes differences in shape and material easy to compare.
const sampleSpectrum = Uint8Array.of(
  230, 198, 132, 181, 124, 163, 148, 96, 114, 70, 86, 61, 48, 77, 47, 33, 24, 17,
);

const sampleWave = Uint8Array.from({ length: 96 }, (_, i) =>
  128 + Math.round(62 * Math.sin(i * 0.21) + 20 * Math.sin(i * 0.58)));

export default function StyleSample({ style, palette }) {
  const canvas = useRef(null);
  useEffect(() => {
    const el = canvas.current;
    drawVisualizer(el.getContext("2d"), {
      width: el.width,
      height: el.height,
      time: 3,
      artOnly: true,
      frequencyData: sampleSpectrum,
      timeData: sampleWave,
      settings: { style, palette, showTitle: false },
    });
  }, [style, palette]);

  return (
    <canvas
      className="style-sample"
      ref={canvas}
      width={216}
      height={144}
      aria-hidden="true"
    />
  );
}
