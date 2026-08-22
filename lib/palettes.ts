import type { RegionRole } from "./types";

export interface Swatch {
  name: string;
  hex: string;
}

export interface SwatchGroup {
  role: RegionRole;
  label: string;
  note: string;
  swatches: Swatch[];
}

/**
 * Curated exterior palettes. These are chosen to behave well under the
 * shading-preserving recolour: mid-lightness, slightly desaturated colours read
 * as real paint, whereas fully saturated primaries read as a sticker.
 */
export const PALETTES: SwatchGroup[] = [
  {
    role: "body",
    label: "Body & walls",
    note: "Large areas read 2–3 shades darker outdoors than on screen.",
    swatches: [
      { name: "Lime Wash", hex: "#F0EADD" },
      { name: "Bone", hex: "#E7DFCE" },
      { name: "Oat", hex: "#DCD1BB" },
      { name: "Greige", hex: "#C9BFAF" },
      { name: "Driftwood", hex: "#B3A895" },
      { name: "Clay Mortar", hex: "#C2A184" },
      { name: "Terracotta", hex: "#B57254" },
      { name: "Sandstone", hex: "#D2A868" },
      { name: "Sage", hex: "#A8B29A" },
      { name: "Olive Grove", hex: "#7E8768" },
      { name: "Cypress", hex: "#5A6551" },
      { name: "Fog", hex: "#BFC4C2" },
      { name: "Harbour Grey", hex: "#8D9694" },
      { name: "Slate Blue", hex: "#6E8090" },
      { name: "Deep Navy", hex: "#33445A" },
      { name: "Graphite", hex: "#4A4A4A" },
      { name: "Charcoal", hex: "#33352F" },
      { name: "Ink", hex: "#22252A" },
    ],
  },
  {
    role: "roof",
    label: "Roof",
    note: "Keep the roof darker than the body — it anchors the house visually.",
    swatches: [
      { name: "Slate Black", hex: "#2B2E31" },
      { name: "Charcoal Shingle", hex: "#3B3F42" },
      { name: "Weathered Pewter", hex: "#565B5E" },
      { name: "Storm", hex: "#4B5560" },
      { name: "Blue Slate", hex: "#3F4C5A" },
      { name: "Forest Tile", hex: "#374538" },
      { name: "Bark", hex: "#4A3B30" },
      { name: "Chestnut", hex: "#6B4630" },
      { name: "Barn Red", hex: "#7A3A2E" },
      { name: "Clay Tile", hex: "#A55B3C" },
      { name: "Adobe", hex: "#B87A54" },
      { name: "Copper Patina", hex: "#5E8B7E" },
    ],
  },
  {
    role: "trim",
    label: "Trim & fascia",
    note: "Highest contrast against the body gives the crispest silhouette.",
    swatches: [
      { name: "Pure White", hex: "#FBFAF7" },
      { name: "Chalk", hex: "#F2EEE5" },
      { name: "Almond", hex: "#EAE1D0" },
      { name: "Stone", hex: "#D6D1C7" },
      { name: "Putty", hex: "#B8B2A6" },
      { name: "Iron", hex: "#3E4247" },
      { name: "Off Black", hex: "#232426" },
      { name: "Bronze", hex: "#5A4A38" },
    ],
  },
  {
    role: "door",
    label: "Front door",
    note: "The one place to be brave — it is small enough to be reversible.",
    swatches: [
      { name: "Oxblood", hex: "#7B2D26" },
      { name: "Signal Red", hex: "#A8342B" },
      { name: "Rust", hex: "#B2603A" },
      { name: "Ochre", hex: "#C58A2E" },
      { name: "Mustard", hex: "#B78B1F" },
      { name: "Racing Green", hex: "#28453A" },
      { name: "Bottle", hex: "#345244" },
      { name: "Teal", hex: "#2E6470" },
      { name: "Peacock", hex: "#1F5A73" },
      { name: "Indigo", hex: "#2D3C63" },
      { name: "Plum", hex: "#5A3550" },
      { name: "Jet", hex: "#1E1F21" },
    ],
  },
  {
    role: "window",
    label: "Windows & glazing",
    note: "Tint glass gently — glass keeps its reflections, so subtle wins.",
    swatches: [
      { name: "Clear Sky", hex: "#9FB6C4" },
      { name: "Dusk Glass", hex: "#6E7F8C" },
      { name: "Smoked", hex: "#4A5257" },
      { name: "Bronze Glass", hex: "#6B5A48" },
      { name: "White Frame", hex: "#F4F1EA" },
      { name: "Anthracite Frame", hex: "#31343A" },
      { name: "Oak Frame", hex: "#9A7550" },
      { name: "Sage Frame", hex: "#7E8B79" },
    ],
  },
  {
    role: "accent",
    label: "Accents",
    note: "Shutters, railings, garage doors, gutters.",
    swatches: [
      { name: "Chalk", hex: "#F2EEE5" },
      { name: "Putty", hex: "#B8B2A6" },
      { name: "Iron", hex: "#3E4247" },
      { name: "Off Black", hex: "#232426" },
      { name: "Racing Green", hex: "#28453A" },
      { name: "Oxblood", hex: "#7B2D26" },
      { name: "Slate Blue", hex: "#6E8090" },
      { name: "Bronze", hex: "#5A4A38" },
    ],
  },
];

export interface DesignerScheme {
  name: string;
  blurb: string;
  /** Colour per role — applied to whichever regions carry that role. */
  colors: Record<RegionRole, string>;
}

/**
 * Whole-house combinations. This is the answer to "I can't decide": one click
 * dresses every region at once in a combination that is known to work.
 */
export const DESIGNER_SCHEMES: DesignerScheme[] = [
  {
    name: "Farmhouse White",
    blurb: "Crisp, timeless, high resale",
    colors: {
      body: "#F0EADD",
      trim: "#FBFAF7",
      roof: "#2B2E31",
      door: "#1E1F21",
      window: "#F4F1EA",
      accent: "#232426",
    },
  },
  {
    name: "Coastal Fog",
    blurb: "Soft greys with a warm door",
    colors: {
      body: "#BFC4C2",
      trim: "#FBFAF7",
      roof: "#4B5560",
      door: "#7B2D26",
      window: "#F4F1EA",
      accent: "#3E4247",
    },
  },
  {
    name: "Cotswold Sage",
    blurb: "Green body, chalk trim, clay roof",
    colors: {
      body: "#A8B29A",
      trim: "#F2EEE5",
      roof: "#6B4630",
      door: "#28453A",
      window: "#F2EEE5",
      accent: "#5A4A38",
    },
  },
  {
    name: "Ink & Oak",
    blurb: "Dark, modern, dramatic",
    colors: {
      body: "#33352F",
      trim: "#232426",
      roof: "#2B2E31",
      door: "#C58A2E",
      window: "#9A7550",
      accent: "#9A7550",
    },
  },
  {
    name: "Terracotta Sun",
    blurb: "Mediterranean warmth",
    colors: {
      body: "#DCD1BB",
      trim: "#FBFAF7",
      roof: "#A55B3C",
      door: "#2E6470",
      window: "#F4F1EA",
      accent: "#B57254",
    },
  },
  {
    name: "Harbour Navy",
    blurb: "Deep blue with white bones",
    colors: {
      body: "#33445A",
      trim: "#FBFAF7",
      roof: "#2B2E31",
      door: "#A8342B",
      window: "#FBFAF7",
      accent: "#FBFAF7",
    },
  },
  {
    name: "Desert Clay",
    blurb: "Sand body, bronze accents",
    colors: {
      body: "#C2A184",
      trim: "#EAE1D0",
      roof: "#4A3B30",
      door: "#345244",
      window: "#6B5A48",
      accent: "#5A4A38",
    },
  },
  {
    name: "Slate Modern",
    blurb: "Cool greys, black windows",
    colors: {
      body: "#8D9694",
      trim: "#232426",
      roof: "#3B3F42",
      door: "#1F5A73",
      window: "#31343A",
      accent: "#31343A",
    },
  },
];

/**
 * Starting colour for a freshly created region.
 *
 * Body deliberately starts on Sage rather than a beige: most houses already
 * are some flavour of off-white or beige, and a default that close to the
 * original makes the very first click look like nothing happened.
 */
export const ROLE_DEFAULT_COLOR: Record<RegionRole, string> = {
  body: "#A8B29A",
  trim: "#FBFAF7",
  roof: "#3B3F42",
  door: "#7B2D26",
  window: "#6E7F8C",
  accent: "#3E4247",
};

export const ROLE_LABEL: Record<RegionRole, string> = {
  body: "Body",
  trim: "Trim",
  roof: "Roof",
  door: "Door",
  window: "Window",
  accent: "Accent",
};
