export const sections = {
  "About": { aboutTitle: "Heading", aboutDescription: "Description" },
  "Homepage": {
    heroLabel: "Heading label", heroTitle: "Main headline", heroDescription: "Introduction",
    explore: "Primary button", start: "Secondary button",
  },
  "Resource library": {
    libraryLabel: "Heading label", libraryTitle: "Heading", libraryDescription: "Introduction",
  },
  "Start Here": {
    startLabel: "Heading label", startTitle: "Heading",
    stepOneTitle: "First step title", stepOne: "First step description",
    stepTwoTitle: "Second step title", stepTwo: "Second step description",
    stepThreeTitle: "Third step title", stepThree: "Third step description",
  },
  "What I’m Learning": { learningHeading: "Heading", learningIntro: "Introduction" },
  "Footer contact": { contactHeading: "Heading", contactNote: "Contact note", contactEmail: "Public email address", contactWebsite: "Website URL (HTTPS)" },
  "Responsible AI and footer": {
    ethicsLabel: "Heading label", ethicsTitle: "Heading", ethicsDescription: "Description",
    churchLink: "Church link text", footerDescription: "Footer description",
  },
};

export const colors = {
  navy: ["Banner and footer", "#102d40"],
  accent: ["Accent and buttons", "#087d73"],
  highlight: ["Main homepage button", "#72e0c9"],
  background: ["Page background", "#f7f9fa"],
  band: ["Getting started background", "#eaf2f3"],
};

export const images = { logo: "Logo", hero: "Homepage photo", ethics: "Responsible AI photo" };
export const homeBlocks = { hero: "Welcome banner", start: "Start Here", ethics: "Responsible AI" };

export const textKeys = Object.values(sections).flatMap(Object.keys);

export function normalizeDesign(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const design = { text: {}, colors: {}, images: {} };

  for (const [group, keys, validate] of [
    ["text", textKeys, value => value.length <= 800],
    ["colors", Object.keys(colors), value => /^#[0-9a-f]{6}$/i.test(value)],
    ["images", Object.keys(images), value => value.length <= 380000 &&
      /^data:image\/webp;base64,[a-z0-9+/]+=*$/i.test(value)],
  ]) {
    const values = input[group];
    if (!values || typeof values !== "object" || Array.isArray(values)) return null;
    for (const key of keys) {
      if (!Object.hasOwn(values, key)) continue;
      const value = values[key];
      if (typeof value !== "string" || !validate(value)) return null;
      design[group][key] = value;
    }
  }

  if (input.layout !== undefined) {
    const ids = Object.keys(homeBlocks);
    if (!Array.isArray(input.layout) || input.layout.length !== ids.length ||
        new Set(input.layout).size !== ids.length || input.layout.some(id => !Object.hasOwn(homeBlocks, id))) return null;
    design.layout = [...input.layout];
  }
  return design;
}
