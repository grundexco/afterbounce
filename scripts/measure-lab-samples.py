"""Refresh the lab's small waveform overviews from the four authorized public excerpts."""
import array, json, pathlib, subprocess
root = pathlib.Path(__file__).resolve().parents[1]
files = {"melody":"public/lab-audio/melody.mp3","percussion":"public/lab-audio/percussion.mp3","original":"samples/drum-arrangement.wav","revision":"samples/final-master.wav"}
data = {}
for key, f in files.items():
    raw = subprocess.check_output(["ffmpeg","-v","error","-i",str(root / f),"-ar","8000","-ac","2","-f","f32le","-"])
    pcm = array.array("f", raw)
    stride = max(2, len(pcm) // 320 * 2)
    peaks = [round(min(1,max(abs(v) for v in pcm[i:i+stride])),4) for i in range(0,len(pcm),stride)]
    # A measured detail from the beginning of the actual recording for its paused poster.
    n = min(len(pcm)//2-256, 1600)
    wave=[max(0,min(255,round(128+64*(pcm[2*j]+pcm[2*j+1])))) for j in range(n,n+256)]
    data[key]={"peaks":peaks,"wave":wave}
(root / "app/lab/sample-overviews.json").write_text(json.dumps(data,separators=(",",":"))+"\n")
