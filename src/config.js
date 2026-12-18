export const MODES = [
  { id: "whatif", label: "What If? Adventure", emoji: "🚀", hint: "Wild curiosity-driven adventures" },
  { id: "moral", label: "Clever Moral Story", emoji: "🦜", hint: "Original Panchatantra-style fables" },
];

export const LANGUAGES = [
  { id: "hinglish", label: "Hinglish / Hindi" },
  { id: "english", label: "Indian English" },
];

export const VOICE_OPTIONS = {
  hinglish: [
    { id: "hi-IN-MadhurNeural", label: "Madhur (male)" },
    { id: "hi-IN-SwaraNeural", label: "Swara (female)" },
  ],
  english: [
    { id: "en-IN-PrabhatNeural", label: "Prabhat (male)" },
    { id: "en-IN-NeerjaNeural", label: "Neerja (female)" },
  ],
};

export const ALL_VOICE_IDS = Object.values(VOICE_OPTIONS).flat().map((v) => v.id);

// Image models offered in the UI. "flux" is the default.
export const IMAGE_MODELS = [
  { id: "flux", label: "flux (default)" },
  { id: "zimage", label: "zimage" },
];
export const DEFAULT_IMAGE_MODEL = "flux";

// 10 scenes x 3.5s = 35s
export const SCENE_SEC = 3.5;
export const SCENE_COUNT = 10;

export const BEATS = [
  "Hook",
  "Conflict",
  "Conflict",
  "Clever Twist",
  "Clever Twist",
  "Clever Twist",
  "Clever Twist",
  "Payoff",
  "Payoff",
  "Moral + Question",
];

export const STYLE_SUFFIX =
  "cute 3D Pixar animation style, vibrant rich colors, expressive faces, cinematic lighting, Indian setting, 9:16 vertical";