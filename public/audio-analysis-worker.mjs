import { analyzeSamples } from "./audio-analysis.mjs";
self.onmessage = ({ data }) => {
  try {
    const result = analyzeSamples(
      data.channels,
      data.rate,
      (stage, progress) => {
        self.postMessage({ stage, progress });
      },
    );
    self.postMessage({ result });
  } catch {
    self.postMessage({
      error: "The audio scan stopped. Try scanning this file again.",
    });
  }
};
