import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { BEATS, SCENE_COUNT } from "./config";
import { recentIdeas, saveIdea } from "./db";

const MODEL = "gemini-3.5-flash-lite";

function model(config = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is missing. Add it to .env.local and restart `npm run dev`.");
  return new GoogleGenerativeAI(key).getGenerativeModel({ model: MODEL, generationConfig: config });
}

const FLAVOURS = [
  "a monsoon village", "a kite festival", "a busy railway station", "a mango orchard",
  "a school sports day", "a desert fort in Rajasthan", "a Kerala backwater", "a Himalayan village",
  "a village mela (fair)", "a kirana shop", "a banyan tree full of birds", "a river ghat at sunrise",
  "a jungle near a tea estate", "a cricket match in a gali", "a tiny island in the Sundarbans",
];

const modeText = (mode) =>
  mode === "moral"
    ? `"Clever Moral Story": a completely ORIGINAL Panchatantra-inspired fable with animal and/or village characters where the hero wins through cleverness and kindness, not strength. Do NOT retell any existing Panchatantra, Jataka, Aesop, Akbar-Birbal or Tenali Raman story. Invent a new one.`
    : `"What If? Adventure": a wild, funny, curiosity-driven "What if...?" adventure with a clever twist and a gentle lesson or surprising fun fact.`;

const languageText = (language) =>
  language === "hinglish"
    ? `LANGUAGE for narration: Hinglish, i.e. simple spoken Hindi mixed with common English words, written in DEVANAGARI script (English words like "school" or "magic" also in Devanagari: स्कूल, मैजिक) so a Hindi text-to-speech voice pronounces everything correctly. Warm, energetic storyteller tone.`
    : `LANGUAGE for narration: simple, expressive Indian English a 6-13 year old understands. Warm, energetic storyteller tone.`;

export async function suggestIdea({ mode, language }) {
  const avoid = recentIdeas();
  const flavour = FLAVOURS[Math.floor(Math.random() * FLAVOURS.length)];
  const prompt = `You brainstorm viral YouTube Shorts ideas for Indian kids aged 6-13 and their families.
Format: ${modeText(mode)}
Inspiration setting (use loosely): ${flavour}.
Give ONE fresh, gripping, kid-friendly story idea in a single sentence of at most 28 words, written in English. It must be 100% original, with no existing characters, brands or celebrities. Output only the sentence, nothing else.
${avoid.length ? `Do NOT repeat or closely resemble these earlier ideas:\n- ${avoid.join("\n- ")}` : ""}`;

  const m = model({ temperature: 1.2 });
  const res = await m.generateContent(prompt);
  const idea = res.response.text().trim().replace(/^["'\s]+|["'\s]+$/g, "");
  if (!idea) throw new Error("Gemini returned an empty idea. Try again.");
  saveIdea(idea);
  return idea;
}

const storySchema = {
  type: SchemaType.OBJECT,
  properties: {
    title: { type: SchemaType.STRING },
    moral: { type: SchemaType.STRING },
    character_description: { type: SchemaType.STRING },
    scenes: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          scene_number: { type: SchemaType.INTEGER },
          narration: { type: SchemaType.STRING },
          image_prompt: { type: SchemaType.STRING },
        },
        required: ["scene_number", "narration", "image_prompt"],
      },
    },
  },
  required: ["title", "moral", "character_description", "scenes"],
};

export async function generateStoryboard({ mode, language, topic }) {
  const prompt = `You are the head scriptwriter of a channel making 35-second YouTube Shorts for Indian school kids (6-13) and families.

FORMAT: ${modeText(mode)}
${languageText(language)}
TOPIC / IDEA: ${topic?.trim() ? topic.trim() : "Pick a fresh, gripping idea yourself."}

Write exactly ${SCENE_COUNT} scenes. Each scene is shown for 3.5 seconds, in this 5-beat arc:
- Scene 1 (0-3.5s) HOOK: an irresistible curiosity hook. For What-If mode, start with "What if...". For moral mode, a startling line or question.
- Scenes 2-3 CONFLICT: the problem or danger grows.
- Scenes 4-7 CLEVER TWIST: the hero thinks of a smart, surprising solution.
- Scenes 8-9 PAYOFF: the satisfying result.
- Scene 10 MORAL + QUESTION: one short moral line, then a question inviting viewers to comment.

NARRATION RULES:
- Each scene's narration must be 8 to 11 words so it fits in about 3 seconds of speech.
- Short, punchy, vivid, funny where possible. No stage directions, no emojis.

CHARACTER CONSISTENCY (very important):
- "character_description" = ONE sentence defining the main character's exact look: species or age, body colours, clothing, one signature accessory. Example: "a small brave Indian brown sparrow wearing a tiny red scarf".
- Every "image_prompt" MUST START with the character_description copied WORD FOR WORD, then describe the action, setting, camera angle and emotion for that scene. Max 55 words after the description.
- If a second character appears, describe their full look inside every image_prompt where they appear, using the same words each time.
- image_prompt is always in English. Never ask for text, captions, logos or speech bubbles inside the image.

SAFETY & ORIGINALITY:
- 100% original characters and plots. No existing cartoon characters, brands, celebrities or real people.
- Kid-safe: no violence, gore, scary imagery, romance, politics or religion-bashing. Respectful to all Indian communities.

Return JSON only.`;

  const m = model({
    temperature: 1,
    responseMimeType: "application/json",
    responseSchema: storySchema,
  });

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await m.generateContent(prompt);
      const data = JSON.parse(res.response.text());
      if (!Array.isArray(data.scenes) || data.scenes.length !== SCENE_COUNT) {
        throw new Error(`Gemini returned ${data.scenes?.length ?? 0} scenes instead of ${SCENE_COUNT}`);
      }
      const character = data.character_description.trim();
      return {
        title: data.title.trim(),
        moral: data.moral.trim(),
        character_description: character,
        scenes: data.scenes.map((s, i) => {
          let ip = String(s.image_prompt || "").trim();
          if (!ip.toLowerCase().startsWith(character.toLowerCase().slice(0, 30))) {
            ip = `${character}. ${ip}`;
          }
          return { scene_number: i + 1, beat: BEATS[i], narration: String(s.narration).trim(), image_prompt: ip };
        }),
      };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`Could not generate storyboard: ${lastErr?.message || lastErr}`);
}