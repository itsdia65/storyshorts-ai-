import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createJob } from "@/lib/db";
import { renderJob } from "@/lib/render";
import { ALL_VOICE_IDS, SCENE_COUNT, DEFAULT_IMAGE_MODEL } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { storyboard, topic, mode, language, voice, pollinationsKey, imageModel } = await req.json();

    if (!ALL_VOICE_IDS.includes(voice)) throw new Error("Invalid voice");
    const scenes = storyboard?.scenes;
    if (!Array.isArray(scenes) || scenes.length !== SCENE_COUNT) throw new Error(`Storyboard needs exactly ${SCENE_COUNT} scenes`);
    for (const s of scenes) {
      if (!s.narration?.trim() || !s.image_prompt?.trim()) throw new Error("Every scene needs narration and an image prompt");
      if (s.narration.length > 400 || s.image_prompt.length > 1000) throw new Error("A scene's text is too long");
    }

    const model = String(imageModel || DEFAULT_IMAGE_MODEL).trim();
    if (!/^[a-z0-9._-]{1,40}$/i.test(model)) throw new Error("Invalid image model name");

    const key = String(pollinationsKey || process.env.POLLINATIONS_API_KEY || "").trim();
    if (!key) {
      throw new Error(
        "Pollinations API key is missing. Paste your pk_/sk_ key in Step 1 (or set POLLINATIONS_API_KEY in .env.local). Get one at enter.pollinations.ai."
      );
    }

    const id = randomUUID();
    createJob({
      id,
      topic: topic || "",
      mode: mode || "",
      language: language || "",
      voice,
      storyboard_json: JSON.stringify(storyboard),
    });

    // Fire and forget. The key is passed in memory only and is never saved to the database.
    renderJob(id, { pollKey: key, imageModel: model }).catch((e) => console.error("renderJob crashed", e));

    return NextResponse.json({ jobId: id });
  } catch (e) {
    return NextResponse.json({ error: e.message || "Failed to start render" }, { status: 400 });
  }
}