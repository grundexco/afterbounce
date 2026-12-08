"use client";

import {
  Picker,
  BlindComparison,
  Kit,
  Variations,
  Destinations,
  PhoneCheck,
  Material,
} from "./workflow-editor";
import { Film, Teaser, FrameReview, Shortlist, Campaign, Pack, Sleeve } from "./workflow-release";
import "./workflow-controls.css";

const catalog = [
  [
    "Visual picker",
    "Choose the artwork by sight.",
    "Open the grid and choose a thumbnail without stopping the music.",
    "Illustrated stills use one reference signal. The main canvas uses the mix.",
    Picker,
  ],
  [
    "Blind A/B",
    "Two looks, one four-second passage.",
    "Start a loop, switch between A and B, then reveal your pick.",
    "The two looks share your title, ink and playback position.",
    BlindComparison,
  ],
  [
    "Artist kit",
    "Carry an artist’s visual identity between ideas.",
    "Save a kit, change the ink, then apply the saved version.",
    "Artist kits save type, ink and motion in this browser.",
    Kit,
  ],
  [
    "Keep this, change that",
    "Lock the parts you like while trying variations.",
    "Lock the composition and compare three treatments. Undo any choice.",
    "The lock buttons control which settings stay fixed.",
    Variations,
  ],
  [
    "Start with the output",
    "Choose your destination before arranging the artwork.",
    "Try a moving sleeve, then a wide projector scene.",
    "Each choice sets a composition and frame on the same song.",
    Destinations,
  ],
  [
    "Phone readability",
    "Find trouble before a platform covers the credit.",
    "Switch the safe-area guides on and scrub across a hit.",
    "Guides are approximate and stay out of the artwork.",
    PhoneCheck,
  ],
  [
    "Material sampler",
    "Bring a piece of your own artwork into the cover.",
    "Choose a photo, frame a patch, then put it on the sleeve.",
    "The image stays in memory and disappears on reload.",
    Material,
  ],
  [
    "Melody to master",
    "Turn the evolution of a mix into a four-shot story.",
    "Play the sequence or inspect an individual shot.",
    "Four successive demo mixes. Each cut uses an independently recorded excerpt.",
    Film,
  ],
  [
    "Revision teaser",
    "Compare the arrangement and the master with an edit you control.",
    "Set each in-point and render a six-second A/B clip.",
    "The video uses both demo recordings and the same visual settings.",
    Teaser,
  ],
  [
    "Frame feedback",
    "Pin a visual note to a moment, mix and look.",
    "Add a note, switch looks and reopen its exact cue.",
    "Picture notes stay in this browser.",
    FrameReview,
  ],
  [
    "Hook shortlist",
    "Collect the moments worth sharing.",
    "Save two four-second passages. Audition each and choose a favorite.",
    "Candidates stay in this browser with the source mix and visual settings.",
    Shortlist,
  ],
  [
    "Update a campaign",
    "Move selected clips to a new master.",
    "Audition a replacement, adjust the cue and update the checked clips.",
    "This is a local campaign draft. Original audio files never change.",
    Campaign,
  ],
  [
    "Release pack",
    "Recompose one look for three destinations.",
    "Inspect the contact sheet and save a finished poster in any format.",
    "PNG artwork renders locally. The video action records the selected frame shape.",
    Pack,
  ],
  [
    "Listening sleeve",
    "See what your listeners would open.",
    "Choose the mix and credit visibility, then enter the listener view.",
    "The listener preview runs on this device.",
    Sleeve,
  ],
];
export const workflows = catalog.map(([name, description, tryIt, scope], index) => ({
  id: index + 23,
  name,
  description,
  tryIt,
  scope,
}));
export default function WorkflowControls(props) {
  const Component = catalog[props.id - 23]?.[4];
  if (!Component) return null;
  return (
    <div className="ab-workflow">
      <Component key={props.id} {...props} />
    </div>
  );
}
