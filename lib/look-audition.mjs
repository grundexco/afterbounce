// Looks are ordinary recipe settings. Auditioning never changes the persisted schema.
export const auditionLooks = Object.freeze({
  flyer: {name:"Flyer press",detail:"An oversized club headline above a shifting field of printed color.",settings:{style:"flyer",palette:"fluoro",font:"bricolage",response:"dynamic",intensity:.82}},
  tube: {name:"Tube type",detail:"Italic lettering bends in a glowing, sound-driven tube.",settings:{style:"tube",palette:"sage",font:"bodoni",response:"dynamic",intensity:.78}},
  disc: {name:"Prism disc",detail:"Iridescent grooves catch light above the sleeve title.",settings:{style:"disc",palette:"fluoro",font:"manrope",response:"dynamic",intensity:.77}},
  dye: { name: "Dye front", detail: "Warm pigment swells with the bass.", settings: { style: "dyefront", palette: "ember", response: "dynamic", intensity: .85 } },
  trace: { name: "Phosphor echo", detail: "Cool traces follow the waveform.", settings: { style: "phosphor", palette: "ice", response: "dynamic", intensity: .7 } },
});

export function auditionSettings(settings, id) {
  return auditionLooks[id] ? { ...settings, ...auditionLooks[id].settings } : settings;
}

// Use one window of the selected hook for every look. Peaks are overview amplitudes,
// not beat markers. A flat or missing overview starts at the producer's playhead.
export function auditionPassage({start, end}, duration, peaks, playhead) {
  const length = Math.min(4, end - start);
  let anchor = Number.isFinite(playhead) ? playhead : start;
  let strongest = 0;
  for (let i = 1; i < (peaks?.length || 0); i++) {
    const at = duration * (i + .5) / peaks.length;
    if (at < start || at >= end) continue;
    const rise = peaks[i] - peaks[i - 1];
    if (rise > strongest) {
      strongest = rise;
      anchor = at - length * .35;
    }
  }
  const from = Math.max(start, Math.min(end - length, anchor));
  return {start: from, end: from + length};
}
