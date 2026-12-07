// A short attack catches the downbeat; the longer release keeps the image readable.
// FFT bins cover physical Hz ranges at the AudioContext's actual sample rate.
const unit = x => Math.min(1,Math.max(0,x));
const follow = (prev, target, dt, attack, release) =>
  prev + (target-prev) * -Math.expm1(-dt/(target>prev ? attack : release));

export function createResponse(sampleRate, fftSize) {
  const binHz = sampleRate / fftSize;
  const ranges = [[30,220],[220,2600],[2600,14000]].map(([lo,hi]) =>
    [Math.max(1,Math.floor(lo/binHz)),Math.min(fftSize/2,Math.ceil(hi/binHz))]);
  let last, slow=0;
  const state={bass:0,mid:0,treble:0,attack:0,phase:0};
  const keys=["bass","mid","treble"];
  return (spectrum, waveform, seconds) => {
    const jump = last === undefined || seconds<last || seconds-last>.25;
    const dt=jump ? 1/30 : Math.max(0,seconds-last);
    last=seconds;
    let sum=0;
    for(let i=0;i<waveform.length;i++){
      const x=(waveform[i]-128)/128;
      sum+=x*x;
    }
    const rms=Math.sqrt(sum/Math.max(1,waveform.length));
    // Use absolute amplitude to keep a quiet, narrow-band tone from lighting up the whole print.
    const level=unit(Math.sqrt(Math.max(0,rms-.006))*1.8);
    if(jump) {state.bass=state.mid=state.treble=state.attack=state.phase=0;slow=level;}
    const attack=unit((level-slow)*1.7);
    slow=follow(slow,level,dt,.16,.21);
    state.attack=follow(state.attack,attack,dt,.012,.12);
    for(let b=0;b<ranges.length;b++){
      const [from,to]=ranges[b];let peak=0,power=0;
      for(let i=from;i<to;i++){
        const v=(spectrum[i]||0)/255;peak=Math.max(peak,v);power+=v*v;
      }
      const presence=.72*peak+.28*Math.sqrt(power/Math.max(1,to-from));
      const target=unit(level*presence*(1.06+.30*state.attack));
      const key=keys[b];
      state[key]=follow(state[key],target,dt,.019,.15);
    }
    state.phase+=dt*level;
    return state;
  };
}

export function audioFrames(analyser) {
  analyser.fftSize=2048;
  const frequencyData=new Uint8Array(analyser.frequencyBinCount);
  const timeData=new Uint8Array(analyser.fftSize);
  let envelope=createResponse(analyser.context.sampleRate,analyser.fftSize),previousMode;
  return (seconds,dynamic) => {
    if(dynamic!==previousMode) {
      analyser.smoothingTimeConstant=dynamic ? .24 : .78;
      envelope=createResponse(analyser.context.sampleRate,analyser.fftSize);
      previousMode=dynamic;
    }
    analyser.getByteFrequencyData(frequencyData);
    analyser.getByteTimeDomainData(timeData);
    return { frequencyData,timeData,response:dynamic ? envelope(frequencyData,timeData,seconds) : undefined };
  };
}
