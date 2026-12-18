import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { getJob, updateJob } from "./db";
import { SCENE_SEC, STYLE_SUFFIX, DEFAULT_IMAGE_MODEL } from "./config";

const PY = process.env.PYTHON_CMD || "python";
const FFMPEG = process.env.FFMPEG_CMD || "ffmpeg";
const FFPROBE = process.env.FFPROBE_CMD || "ffprobe";
const FPS = 30;

export const POLLINATIONS_BASE = "https://gen.pollinations.ai";
const IMG_W = parseInt(process.env.POLLINATIONS_WIDTH || "720", 10);
const IMG_H = parseInt(process.env.POLLINATIONS_HEIGHT || "1280", 10);

export const OUTPUT_DIR = path.join(process.cwd(), "output");
const BGM = path.join(process.cwd(), "public", "music", "story-bg.mp3");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (i) => String(i + 1).padStart(2, "0");

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, ...opts });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => {
      err += d;
      if (err.length > 8000) err = err.slice(-8000);
    });
    p.on("error", (e) =>
      reject(new Error(`Could not start "${cmd}". Is it installed and on PATH? (${e.message})`))
    );
    p.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${cmd} failed (exit ${code}): ${err.slice(-700)}`))
    );
  });
}

/* ---------- Pollinations helpers ---------- */
const STATUS_HINTS = {
  400: "Bad request. Check the model name and image size (try a smaller POLLINATIONS_WIDTH/HEIGHT in .env.local).",
  401: "Unauthorized. The API key is missing, mistyped or revoked. Create one at enter.pollinations.ai.",
  402: "Insufficient Pollen. Your balance is too low for this request. Check your balance at enter.pollinations.ai.",
  403: "Forbidden. This key may not be allowed to use this model. Check the key's model permissions at enter.pollinations.ai, or pick another model.",
  404: "Not found. The model name may be wrong.",
  429: "Rate limited. Too many requests; wait a bit.",
};

// Turn a raw response body into a short readable message.
export function readableBody(body) {
  const text = String(body || "").trim();
  if (!text) return "(empty response body)";
  try {
    const j = JSON.parse(text);
    const msg =
      (typeof j.error === "string" && j.error) ||
      j?.error?.message ||
      j?.message ||
      j?.detail ||
      text;
    return String(msg).slice(0, 400);
  } catch {
    return text.slice(0, 400);
  }
}

export function describePollinationsHttp(status, statusText, body) {
  const hint = STATUS_HINTS[status] ? ` ${STATUS_HINTS[status]}` : "";
  return `Pollinations HTTP ${status}${statusText ? ` ${statusText}` : ""}: ${readableBody(body)}.${hint}`;
}

function resolveKey(optKey) {
  return String(optKey || process.env.POLLINATIONS_API_KEY || "").trim();
}

/* ---------- Images ---------- */
async function downloadImage({ prompt, seed, basePath, key, model }) {
  const params = new URLSearchParams({
    model,
    width: String(IMG_W),
    height: String(IMG_H),
    nologo: "true",
    seed: String(seed),
  });
  const url = `${POLLINATIONS_BASE}/image/${encodeURIComponent(prompt)}?${params}`;
  const headers = { Authorization: `Bearer ${key}` };

  let lastMsg = "unknown error";

  for (let attempt = 1; attempt <= 4; attempt++) {
    let status = 0;
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(150000) });
      status = res.status;
      const type = res.headers.get("content-type") || "";

      if (res.ok && type.startsWith("image/")) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 5000) {
          const ext = type.includes("png") ? ".png" : type.includes("webp") ? ".webp" : ".jpg";
          const file = basePath + ext;
          fs.writeFileSync(file, buf);
          return file;
        }
        lastMsg = `Pollinations returned an image that was suspiciously small (${buf.length} bytes).`;
      } else {
        const body = await res.text().catch(() => "");
        lastMsg = res.ok
          ? `Pollinations HTTP ${res.status} but the response was "${type || "unknown type"}", not an image: ${readableBody(body)}`
          : describePollinationsHttp(res.status, res.statusText, body);
      }
      console.error(`[pollinations] attempt ${attempt}/4 -> ${lastMsg}`);

      // Errors that retrying cannot fix: stop immediately and show the real reason.
      if ([400, 401, 402, 403, 404].includes(status)) throw new Error(lastMsg);
    } catch (e) {
      if (e.message === lastMsg) throw e; // our own fail-fast error
      const cause = e?.cause?.code || e?.cause?.message || "";
      lastMsg = `Network error talking to Pollinations: ${e.name === "TimeoutError" ? "request timed out after 150s" : e.message}${cause ? ` (${cause})` : ""}`;
      console.error(`[pollinations] attempt ${attempt}/4 -> ${lastMsg}`);
    }
    if (attempt < 4) await sleep((status === 429 ? 10000 : 4000) * attempt);
  }
  throw new Error(`${lastMsg} (gave up after 4 tries)`);
}

/* ---------- Voice (edge-tts, free) ---------- */
async function tts(text, voice, outMp3) {
  const txt = outMp3.replace(/\.mp3$/, ".txt");
  fs.writeFileSync(txt, text, "utf8");
  const args = ["-m", "edge_tts", "--file", txt, "--voice", voice, "--rate=+8%", "--write-media", outMp3];
  const env = { ...process.env, PYTHONUTF8: "1" };
  try {
    await run(PY, args, { env });
  } catch {
    await sleep(1500);
    await run(PY, args, { env }); // one retry for network hiccups
  }
}

async function duration(file) {
  const out = await run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return parseFloat(out.trim()) || 0;
}

/* ---------- Camera moves (all zoom in, some pan) ---------- */
const MOVES = [
  (F) => `z='1+0.2*on/${F}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`,
  (F) => `z='1.12+0.08*on/${F}':x='(iw-iw/zoom)*on/${F}':y='ih/2-(ih/zoom/2)'`,
  (F) => `z='1+0.2*on/${F}':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*0.25'`,
  (F) => `z='1.12+0.08*on/${F}':x='(iw-iw/zoom)*(1-on/${F})':y='ih/2-(ih/zoom/2)'`,
];

/* ---------- Main pipeline ---------- */
// opts = { pollKey, imageModel }  (the key is kept in memory only, never saved to the database)
export async function renderJob(jobId, opts = {}) {
  const job = getJob(jobId);
  const story = JSON.parse(job.storyboard_json);
  const dir = path.join(OUTPUT_DIR, jobId);
  fs.mkdirSync(dir, { recursive: true });
  const n = story.scenes.length;
  const totalSec = n * SCENE_SEC;
  const frames = Math.round(SCENE_SEC * FPS);
  const seed = Math.floor(Math.random() * 900000) + 1000; // same seed for every scene helps consistency
  const key = resolveKey(opts.pollKey);
  const model = opts.imageModel || DEFAULT_IMAGE_MODEL;

  const set = (progress, message) => updateJob(jobId, { status: "running", progress, message });

  try {
    if (!key) {
      throw new Error(
        "No Pollinations API key. Paste one in the app (Step 1) or set POLLINATIONS_API_KEY in .env.local. Get one at enter.pollinations.ai."
      );
    }

    /* 1. Images */
    const images = [];
    for (let i = 0; i < n; i++) {
      set(Math.round(2 + (i / n) * 43), `🎨 Painting scene ${i + 1} of ${n} (${model})…`);
      const prompt = `${story.scenes[i].image_prompt}, ${STYLE_SUFFIX}`;
      try {
        images.push(await downloadImage({ prompt, seed, basePath: path.join(dir, `scene-${pad(i)}`), key, model }));
      } catch (e) {
        throw new Error(`Scene ${i + 1} image failed. ${e.message}`);
      }
    }

    /* 2. Voiceover, one clip per scene, each fitted to exactly 3.5s so audio matches the picture */
    const wavNames = [];
    for (let i = 0; i < n; i++) {
      set(Math.round(45 + (i / n) * 25), `🎙️ Recording voice for scene ${i + 1} of ${n}…`);
      const mp3 = path.join(dir, `voice-${pad(i)}.mp3`);
      await tts(story.scenes[i].narration, job.voice, mp3);
      const d = await duration(mp3);
      const tempo = d > SCENE_SEC - 0.1 ? Math.min(d / (SCENE_SEC - 0.1), 1.4) : 1;
      const af = `${tempo > 1 ? `atempo=${tempo.toFixed(3)},` : ""}apad=whole_dur=${SCENE_SEC}`;
      const wav = `voice-${pad(i)}.wav`;
      await run(FFMPEG, ["-y", "-i", mp3, "-af", af, "-t", String(SCENE_SEC), "-ar", "44100", "-ac", "2", path.join(dir, wav)]);
      wavNames.push(wav);
    }
    fs.writeFileSync(path.join(dir, "voice-list.txt"), wavNames.map((w) => `file '${w}'`).join("\n"));
    await run(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", path.join(dir, "voice-list.txt"), "-c", "copy", path.join(dir, "voice.wav")]);

    /* 3. Zoom/pan clips (images are upscaled to 1620x2880 first so the zoom stays smooth) */
    const clipNames = [];
    for (let i = 0; i < n; i++) {
      set(Math.round(70 + (i / n) * 22), `🎬 Animating scene ${i + 1} of ${n}…`);
      const clip = `clip-${pad(i)}.mp4`;
      const vf =
        `scale=1620:2880:force_original_aspect_ratio=increase,crop=1620:2880,` +
        `zoompan=${MOVES[i % MOVES.length](frames)}:d=${frames}:s=1080x1920:fps=${FPS},format=yuv420p`;
      await run(FFMPEG, [
        "-y", "-i", images[i], "-vf", vf, "-frames:v", String(frames),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS),
        path.join(dir, clip),
      ]);
      clipNames.push(clip);
    }
    fs.writeFileSync(path.join(dir, "clips.txt"), clipNames.map((c) => `file '${c}'`).join("\n"));
    await run(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", path.join(dir, "clips.txt"), "-c", "copy", path.join(dir, "video.mp4")]);

    /* 4. Final mix: voice + background music at -18dB */
    set(94, "🎞️ Mixing voice + music and exporting MP4…");
    const finalPath = path.join(dir, "final.mp4");
    const hasBgm = fs.existsSync(BGM);
    const args = ["-y", "-i", path.join(dir, "video.mp4"), "-i", path.join(dir, "voice.wav")];
    if (hasBgm) {
      args.push("-stream_loop", "-1", "-i", BGM, "-filter_complex",
        `[2:a]volume=-18dB,atrim=0:${totalSec},asetpts=PTS-STARTPTS,afade=t=out:st=${totalSec - 2.5}:d=2.5[bg];` +
        `[1:a][bg]amix=inputs=2:duration=first:normalize=0:dropout_transition=0[a]`,
        "-map", "0:v", "-map", "[a]");
    } else {
      args.push("-map", "0:v", "-map", "1:a");
    }
    args.push("-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(totalSec), "-movflags", "+faststart", finalPath);
    await run(FFMPEG, args);

    updateJob(jobId, {
      status: "done",
      progress: 100,
      message: hasBgm ? "Your Short is ready! 🎉" : "Your Short is ready (no music file found at public/music/story-bg.mp3).",
      video_path: finalPath,
    });
  } catch (e) {
    console.error("[render]", e);
    updateJob(jobId, { status: "error", message: "Render failed", error: String(e?.message || e) });
  }
}