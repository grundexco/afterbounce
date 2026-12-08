// Anchors are points on the artwork. The compositor also bounds the whole typeset
// block inside the portrait frame, leaving room for social captions and controls.
export const titleFaces = {
  bricolage: { name: "Bricolage Grotesque", family: "AB Bricolage", weight: 680 },
  manrope: { name: "Manrope", family: "AB Manrope", weight: 620 },
  bodoni: { name: "Bodoni Moda Italic", family: "AB Bodoni", weight: 600, italic: true },
  barlow: { name: "Barlow Semi Condensed", family: "AB Barlow", weight: 700 },
};
// Old IDs can still be opened, previewed and exported without rewriting the saved record.
const retiredFaces = {syne:"bricolage",bungee:"barlow",newsreader:"bodoni"};
export function currentTitleFace(id) {
  return typeof id!=="string" ? undefined : Object.hasOwn(titleFaces,id) ? id :
    Object.hasOwn(retiredFaces,id) ? retiredFaces[id] : undefined;
}
export const compositions = {
  // horizontal anchor, vertical anchor, alignment, measure, tilt, movement, description
  flyer:    [.09,.23,"left",  .71, 0,     "press","Headline above the printed ink field"],
  tube:     [.45,.48,"center",.70, 0,     "tube","Letterforms bend across the phosphor screen"],
  disc:     [.47,.635,"center",.68, 0,    "disc","Sleeve title at the edge of the disc"],
  orbit:    [.47,.49,"center",.54, 0,     "orbit","Centered inside the inner orbit"],
  ribbon:   [.16,.45,"left",  .63,-.074, "swell","Rides the leading ribbon"],
  bars:     [.12,.32,"left",  .62, 0,     "meter","Floats above the spectrum peaks"],
  bloom:    [.56,.46,"center",.46,-.033, "swell","Set into the dark heart of the bloom"],
  phase:    [.77,.37,"right", .58, .085, "slide","Follows the crossing exposure lines"],
  halation: [.12,.65,"left",  .60,-.046, "light","Glides along the shadow side of the seam"],
  slitscan: [.77,.24,"right", .56, 0,     "slide","Aligned to the upper edges of the film cuts"],
  filings:  [.45,.31,"center",.59,-.036, "orbit","Suspended between the magnetic poles"],
  soapfilm: [.12,.56,"left",  .48, .038, "swell","Drifts along the membrane’s lower rim"],
  cymatics: [.76,.62,"right", .64,-.125, "meter","Etched along the tilted plate"],
  dyefront: [.12,.235,"left", .66, .024, "wick","Printed into the paper above the pigment"],
  phosphor: [.24,.66,"left",  .53,-.05,  "echo","Trails the returning phosphor beam"],
};

let fontEpoch = 0;
const fonts = new Map();
export function readyTitleFont(id) {
  id=currentTitleFace(id);
  const face = titleFaces[id];
  if (!face || !globalThis.document?.fonts) return Promise.resolve();
  if (!fonts.has(id)) {
    const pending = document.fonts.load((face.italic ? "italic " : "") + face.weight + ' 40px "' + face.family + '"')
      .then(() => { fontEpoch++; }).catch(() => { fonts.delete(id); });
    fonts.set(id,pending);
  }
  return fonts.get(id);
}
export const titleFontEpoch = () => fontEpoch;
