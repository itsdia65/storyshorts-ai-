import { randomUUID } from "crypto";
import { createJob, getJob, updateJob, getAutoPilotConfig, updateAutoPilotConfig } from "./db";
import { renderJob } from "./render";
import { DEFAULT_IMAGE_MODEL, VOICE_OPTIONS } from "./config";
import { uploadShortToYouTube } from "./youtube";

const SIMPLE_DESCRIPTION = `Can you guess what happens at the end? 👀✨ Watch till the last second for a fun surprise! 

Tell us what you think in the comments! 👇
Don't forget to Like & Subscribe for a new animated story every day! 🔔🎬

#Shorts #AnimatedStory #KidsStories #MoralStories #Cartoon #StoryTime #ViralShorts`;

let isRunningNow = false;

export async function runAutoPilotOnce() {
  if (isRunningNow) {
    return { started: false, reason: "Already running a Short right now" };
  }

  const cfg = getAutoPilotConfig();
  const pollKey = String(process.env.POLLINATIONS_API_KEY || "").trim();
  if (!pollKey) {
    updateAutoPilotConfig({ last_status: "Error: Set POLLINATIONS_API_KEY in .env.local" });
    throw new Error("POLLINATIONS_API_KEY is missing in .env.local");
  }

  isRunningNow = true;
  updateAutoPilotConfig({ last_status: "Step 1/4: Generating viral idea & storyboard…" });

  try {
    const baseUrl = "http://localhost:3000";

    // 1. Auto-suggest a fresh idea
    const sugRes = await fetch(`${baseUrl}/api/suggest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: cfg.mode, language: cfg.language }),
    });
    const sugData = await sugRes.json();
    if (!sugRes.ok) throw new Error(sugData.error || "Failed to suggest idea");

    // 2. Generate storyboard
    const sbRes = await fetch(`${baseUrl}/api/storyboard`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: cfg.mode, language: cfg.language, topic: sugData.idea }),
    });
    const sbData = await sbRes.json();
    if (!sbRes.ok) throw new Error(sbData.error || "Failed to generate storyboard");

    const storyboard = sbData.storyboard;
    const validVoice = cfg.voice || VOICE_OPTIONS[cfg.language]?.[0]?.id || "hi-IN-MadhurNeural";

    // 3. Render video
    const jobId = randomUUID();
    createJob({
      id: jobId,
      topic: sugData.idea,
      mode: cfg.mode,
      language: cfg.language,
      voice: validVoice,
      storyboard_json: JSON.stringify(storyboard),
    });

    updateAutoPilotConfig({ last_status: `Step 2/4: Rendering video (${storyboard.title})…` });
    await renderJob(jobId, { pollKey, imageModel: DEFAULT_IMAGE_MODEL });

    const finishedJob = getJob(jobId);
    if (!finishedJob || finishedJob.status !== "done") {
      throw new Error(finishedJob?.error || "Render failed");
    }

    // 4. Upload to YouTube
    updateAutoPilotConfig({ last_status: "Step 3/4: Uploading Short to YouTube…" });
    const title = `${storyboard.title || sugData.idea} 😱✨`;
    const uploaded = await uploadShortToYouTube({
      videoPath: finishedJob.video_path,
      jobId,
      title,
      description: SIMPLE_DESCRIPTION,
      privacyStatus: cfg.privacy || "public",
    });

    updateJob(jobId, {
      youtube_video_id: uploaded.id,
      youtube_status: cfg.privacy || "public",
    });

    updateAutoPilotConfig({
      last_status: `✅ Published "${storyboard.title}" (https://youtube.com{uploaded.id})`,
    });

    return { started: true, videoId: uploaded.id };
  } catch (err) {
    console.error("AutoPilot failed:", err);
    updateAutoPilotConfig({ last_status: `❌ Failed: ${err.message}` });
    throw err;
  } finally {
    isRunningNow = false;
  }
}

// Background ticker (checks every 60 seconds while Next.js server is running)
const g = globalThis;
if (!g.__storyshortsSchedulerStarted) {
  g.__storyshortsSchedulerStarted = true;
  setInterval(() => {
    try {
      const cfg = getAutoPilotConfig();
      if (!cfg || !cfg.enabled || isRunningNow) return;

      const now = new Date();
      const today = now.toISOString().slice(0, 10); // YYYY-MM-DD
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const currentHHMM = `${hh}:${mm}`;

      if (cfg.last_run_date !== today && currentHHMM >= cfg.run_time) {
        updateAutoPilotConfig({ last_run_date: today });
        runAutoPilotOnce().catch(() => {});
      }
    } catch (e) {
      console.error("Scheduler check error:", e);
    }
  }, 60 * 1000);
}
