import { useEffect, useRef } from "react";
import { drawVisualizer } from "../../lib/visualizer-renderer";

// All three looks use the same illustrative frame so the choice is about style.
const sampleSpectrum = Uint8Array.of(
  230, 198, 132, 181, 124, 163, 148, 96, 114, 70, 86, 61, 48, 77, 47, 33, 24, 17,
);

export default function StyleSample({ style, palette }) {
  const canvas = useRef(null);
  useEffect(() => {
    const el = canvas.current;
    drawVisualizer(el.getContext("2d"), {
      width: el.width,
      height: el.height,
      time: 3,
      frequencyData: sampleSpectrum,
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
