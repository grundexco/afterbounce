// Keep the original review IDs so existing notes follow the art into the new cut.
export const revisions = [9, 10, 14, 69, 71, 74, 76, 77, 78, 79, 80, 83, 1, 5, 8, 66, 67, 68, 73, 81];

// Four panels per sheet. Camera scenes follow the game on the final sheet.
export function artIndexFor(id) {
  if ([65, 69, 70, 72, 74, 75, 76, 77, 78].includes(id)) return id - 65;
  if (id === 84) return 15;
  return -1;
}

export const worldFaces = [
  ["shrikhand", "Shrikhand", 400],
  ["yellowtail", "Yellowtail", 400],
  ["unifrakturcook", "UnifrakturCook", 700],
  ["audiowide", "Audiowide", 400],
  ["anton", "Anton", 400],
  ["limelight", "Limelight", 400],
  ["cinzel-decorative", "Cinzel Decorative", 700],
  ["bangers", "Bangers", 400],
  ["permanent-marker", "Permanent Marker", 400],
  ["rye", "Rye", 400],
  ["silkscreen", "Silkscreen", 400],
  ["vt323", "VT323", 400],
  ["caveat", "Caveat", 700],
];

export const firstWorld = 45;
// These numbers are also permanent links and browser review keys. Append new studies at the end.
export const worlds = [
  [
    "Velvet melt",
    "shrikhand",
    "Petal curl",
    "A psychedelic gig poster. Bass opens the eye and high notes send ripples through the petals.",
  ],
  [
    "Last train",
    "yellowtail",
    "City depth",
    "City pop at dusk. Windows light up with the mix as the train crosses the skyline.",
  ],
  [
    "Rose window",
    "unifrakturcook",
    "Glasswork",
    "A Gothic rose window. Bass spreads light from the center into the leaded glass.",
  ],
  [
    "Quicksilver",
    "audiowide",
    "Knot tension",
    "Y2K liquid chrome. The bass bends a silver knot while transients catch the edges.",
  ],
  [
    "Indigo tide",
    "bodoni",
    "Sea swell",
    "A woodblock seascape. Low notes lift the waves and sharp hits scatter foam.",
  ],
  [
    "Optical rush",
    "anton",
    "Tunnel twist",
    "Op art in motion. The checkerboard pulls inward and flexes around each hit.",
  ],
  [
    "Sun print",
    "bodoni",
    "Frond spread",
    "A botanical cyanotype. Leaves unfurl in the low end and change exposure with the highs.",
  ],
  [
    "Golden hour",
    "limelight",
    "Spire height",
    "An Art Deco skyline. The brass towers rise with the bass as searchlights sweep overhead.",
  ],
  [
    "Heat signature",
    "audiowide",
    "Isotherms",
    "A thermal scan. The mix sends hot fronts through colder bands of color.",
  ],
  [
    "Overprint",
    "bricolage",
    "Ink offset",
    "A Swiss concert poster. Three ink plates slip apart and overprint on the beat.",
  ],
  [
    "Outer orbit",
    "cinzel-decorative",
    "Ring pitch",
    "A science fiction paperback. Sound drags the rings through a shifting planetary shadow.",
  ],
  [
    "Copy machine",
    "anton",
    "Paper tear",
    "A punk photocopy. The speaker cone punches through torn paper on the kick.",
  ],
  [
    "Mothlight",
    "cinzel-decorative",
    "Wingspan",
    "Art Nouveau after dark. The wings fold to the rhythm and the eyespots light up.",
  ],
  [
    "Night drive",
    "audiowide",
    "Road bend",
    "Outrun at sunset. A wireframe pass climbs with the bass and kicks the road sideways.",
  ],
  [
    "Cobalt garden",
    "bodoni",
    "Petal length",
    "A painted porcelain tile. Each phrase opens a new ring of blue flowers.",
  ],
  [
    "Shock panel",
    "bangers",
    "Blast radius",
    "A comic splash page. A burst of ink and lightning frames the title on impact.",
  ],
  [
    "Fault line",
    "manrope",
    "Relief",
    "A topographic survey. Each low note pushes a ridge across the map.",
  ],
  [
    "Vacancy",
    "yellowtail",
    "Neon spread",
    "A roadside neon sign. Bulbs chase the rhythm and the tubes flare on the highs.",
  ],
  [
    "Color loom",
    "bricolage",
    "Weave scale",
    "A geometric textile. Bass shifts the woven bands and high notes pick out the stitches.",
  ],
  [
    "Monolith",
    "anton",
    "Portal width",
    "Brutalist concrete in a red haze. The bass pushes open a passage to the sun.",
  ],
  [
    "Open circuit",
    "permanent-marker",
    "Chalk marks",
    "Neo-expressionist paint. The drums scratch fresh marks into the radio.",
  ],
  [
    "Lily hour",
    "bodoni",
    "Ripple size",
    "A frog jumps between lily pads, landing on the drums as a boat glides past.",
  ],
  [
    "Wheat & stars",
    "caveat",
    "Wind",
    "A painted night sky curls above a hillside village. The music lights up the windows.",
  ],
  [
    "Broken chords",
    "bricolage",
    "Facet spread",
    "Hand-cut paper pieces drift apart and realign as the mix opens up.",
  ],
  [
    "Infrared",
    "anton",
    "Lens flare",
    "A psychedelic city seen from below. The sky pulses through a fisheye lens.",
  ],
  [
    "Fever pitch",
    "bangers",
    "Paint spray",
    "An expressionist mask. Percussion throws fresh streaks of color across the canvas.",
  ],
  [
    "Split light",
    "manrope",
    "Prism spread",
    "Spectral halos circle a beveled glass tile, refracting on each hit.",
  ],
  [
    "Family archive",
    "barlow",
    "Film advance",
    "A black-and-white street photograph. Contact prints advance along the edge.",
  ],
  [
    "Sky candy",
    "shrikhand",
    "Pearl orbit",
    "Glass cherries float above candy clouds. Kicks and snares move each cherry separately.",
  ],
  [
    "Dust carnival",
    "rye",
    "Orbit size",
    "A desert midway under two moons. The wheel chases the beat with colored lights.",
  ],
  [
    "After midnight",
    "bodoni",
    "Rainfall",
    "A rain-streaked windshield. Tail lights bloom through the glass.",
  ],
  [
    "Rodeo stitch",
    "rye",
    "Lasso width",
    "A western jacket. The music pulls a strand of gold thread around the embroidery.",
  ],
  [
    "June air",
    "caveat",
    "Wildflowers",
    "A summer meadow. Long grass bows on the kick and pollen catches the sunlight.",
  ],
  [
    "Save point",
    "silkscreen",
    "Jump height",
    "A grounded pixel traveler hops on transients while the waterfall and landing particles respond.",
  ],
  [
    "Channel zero",
    "vt323",
    "Tracking",
    "A worn CRT broadcast. Snare hits knock the signal out of alignment.",
  ],
  [
    "Root access",
    "vt323",
    "Trace depth",
    "A green-screen terminal builds a moving wireframe from the signal.",
  ],
  [
    "Violet plaza",
    "audiowide",
    "Landscape depth",
    "A mirror ball scatters light over violet mountains, a lagoon and a moving neon terrace.",
  ],
  [
    "Crossfade OS",
    "manrope",
    "Ribbon height",
    "A late-2000s console music menu. Translucent sound ribbons flow behind the icons.",
  ],
  [
    "Flash memory",
    "silkscreen",
    "Flash bloom",
    "Wired earbuds frame a click-wheel player. Swap the LCD spectrum for your own artwork.",
  ],
  [
    "Last exposure",
    "barlow",
    "Light leak",
    "A 35 mm motel photograph. Light leaks flare through a moving strip of film.",
  ],
].map(([name, face, slider, description], i) => ({
  id: firstWorld + i,
  name,
  face,
  slider,
  description,
}));

export const lastIdea = firstWorld + worlds.length - 1;
export const worldFor = (id) => worlds[id - firstWorld];
