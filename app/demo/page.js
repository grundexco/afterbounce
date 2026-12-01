import { demoWav } from "../../lib/demo-audio.js";
import DemoPlayer from "./player";
import "./demo.css";

export const metadata = { title: "Relay · Listening demo — Afterbounce" };

function waveform(revised) {
  const samples = demoWav(revised);
  const count = (samples.length - 44) / 2;
  return Array.from({ length: 100 }, (_, index) => {
    let energy = 0;
    const from = Math.floor((index * count) / 100);
    const to = Math.floor(((index + 1) * count) / 100);
    for (let frame = from; frame < to; frame++) {
      const level = samples.readInt16LE(44 + 2 * frame) / 32768;
      energy += level * level;
    }
    return Math.min(100, Math.round(340 * Math.sqrt(energy / (to - from))));
  });
}
export default function DemoPage() {
  return (
    <main className="demo-room">
      <nav>
        <a href="/" className="demo-wordmark">
          afterbounce<span>.</span>
        </a>
        <a href="/">Open library →</a>
      </nav>
      <header>
        <p>Listening room / Demo</p>
        <h1>Relay</h1>
        <div>
          108 BPM <span>/</span> F minor <span>/</span> 8 bars
        </div>
      </header>
      <DemoPlayer waves={[waveform(false), waveform(true)]} />
      <p className="demo-credit">
        Original synthesized demo audio. Try both mixes in your library with
        “Use demo beat” and “Use demo revision”.
      </p>
      <footer>Made for MIS325.</footer>
    </main>
  );
}
