import { worldFor } from "./worlds.mjs";
import {
  meadow,
  savePoint,
  channel,
  terminal,
  plaza,
  consoleMenu,
  musicPlayer,
  negative,
} from "./world-screens.mjs";
import {
  infrared,
  fever,
  prism,
  archive,
  candy,
  carnival,
  windshield,
  rodeo,
} from "./world-sleeves.mjs";
import { radio, lilies, starfield, stillLife } from "./world-paintings.mjs";
import { splash, contours, neon, loom, monolith } from "./world-graphics.mjs";
import { outerOrbit, xerox, nouveau, outrun, porcelain } from "./world-scenes.mjs";
import { optical, cyanotype, deco, thermal, overprint } from "./world-prints.mjs";
import { velvet, lastTrain, roseWindow, mercury, woodcut } from "./world-posters.mjs";

const scenes = {
  45: velvet,
  46: lastTrain,
  47: roseWindow,
  48: mercury,
  49: woodcut,
  50: optical,
  51: cyanotype,
  52: deco,
  53: thermal,
  54: overprint,
  55: outerOrbit,
  56: xerox,
  57: nouveau,
  58: outrun,
  59: porcelain,
  60: splash,
  61: contours,
  62: neon,
  63: loom,
  64: monolith,
  65: radio,
  66: lilies,
  67: starfield,
  68: stillLife,
  69: infrared,
  70: fever,
  71: prism,
  72: archive,
  73: candy,
  74: carnival,
  75: windshield,
  76: rodeo,
  77: meadow,
  78: savePoint,
  79: channel,
  80: terminal,
  81: plaza,
  82: consoleMenu,
  83: musicPlayer,
  84: negative,
};

export function drawWorld(c, f) {
  const world = worldFor(f.look);
  const font = f.font || world.face;
  const mixedCase = ["yellowtail", "bodoni", "shrikhand", "unifrakturcook", "caveat"].includes(font);
  const t = f.reducedMotion ? 0 : f.time || 0;
  scenes[f.look](c, {
    ...f,
    t,
    font,
    lettering: mixedCase ? f.title : f.title.toUpperCase(),
  });
}
