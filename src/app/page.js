
"use client";

import { useEffect, useState } from "react";
import { MODES, LANGUAGES, VOICE_OPTIONS, SCENE_SEC, IMAGE_MODELS, DEFAULT_IMAGE_MODEL } from "@/lib/config";

async function api(url, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Request failed (HTTP ${r.status})`);
  return d;
}

const fmt = (s) => `${s.toFixed(1).replace(/\.0$/, "")}s`;

const beatColor = {
  Hook: "bg-pink-500/20 text-pink-300",
  Conflict: "bg-orange-500/20 text-orange-300",
  "Clever Twist": "bg-violet-500/20 text-violet-300",
  Payoff: "bg-emerald-500/20 text-emerald-300",
  "Moral + Question": "bg-sky-500/20 text-sky-300",
};

export default function Home() {
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState("whatif");
  const [language, setLanguage] = useState("hinglish");
  const [voice, setVoice] = useState(VOICE_OPTIONS.hinglish[0].id);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [story, setStory] = useState(null);
  const [lastChar, setLastChar] = useState("");
  const [jobId, setJobId] = useState(null);
  const [job, setJob] = useState(null);

  // Pollinations settings (saved in this browser only)
  const [pollKey, setPollKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [imageModel, setImageModel] = useState(DEFAULT_IMAGE_MODEL);
  const [keyCheck, setKeyCheck] = useState(null);

  useEffect(() => {
    try {
      setPollKey(localStorage.getItem("ssai_pollKey") || "");
      setImageModel(localStorage.getItem("ssai_imageModel") || DEFAULT_IMAGE_MODEL);
    } catch {
      /* localStorage unavailable */
    }
  }, []);

  const savePollKey = (v) => {
    setPollKey(v);
    setKeyCheck(null);
    try {
      localStorage.setItem("ssai_pollKey", v);
    } catch {}
  };
  const saveImageModel = (v) => {
    setImageModel(v);
    try {
      localStorage.setItem("ssai_imageModel", v);
    } catch {}
  };

  const testKey = async () => {
    setKeyCheck({ pending: true });
    try {
      const d = await api("/api/pollinations-check", { key: pollKey });
      setKeyCheck(d);
    } catch (e) {
      setKeyCheck({ ok: false, message: e.message });
    }
  };

  const changeLanguage = (l) => {
    setLanguage(l);
    setVoice(VOICE_OPTIONS[l][0].id);
  };

  const suggest = async () => {
    setError("");
    setBusy("suggest");
    try {
      const d = await api("/api/suggest", { mode, language });
      setTopic(d.idea);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const generate = async () => {
    setError("");
    setBusy("story");
    try {
      const d = await api("/api/storyboard", { mode, language, topic });
      setStory(d.storyboard);
      setLastChar(d.storyboard.character_description);
      setStep(2);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const updateScene = (i, field, value) =>
    setStory((s) => ({ ...s, scenes: s.scenes.map((sc, idx) => (idx === i ? { ...sc, [field]: value } : sc)) }));

  const applyCharacter = () => {
    const next = story.character_description.trim();
    if (!next) return;
    setStory((s) => ({
      ...s,
      scenes: s.scenes.map((sc) => ({
        ...sc,
        image_prompt:
          lastChar && sc.image_prompt.includes(lastChar)
            ? sc.image_prompt.replace(lastChar, () => next)
            : `${next}. ${sc.image_prompt}`,
      })),
    }));
    setLastChar(next);
  };

  const render = async () => {
    setError("");
    setBusy("render");
    try {
      const d = await api("/api/render", {
        storyboard: story,
        topic,
        mode,
        language,
        voice,
        pollinationsKey: pollKey.trim(),
        imageModel,
      });
      setJob(null);
      setJobId(d.jobId);
      setStep(3);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  // Poll render progress
  useEffect(() => {
    if (!jobId) return;
    let stop = false;
    let timer;
    const tick = async () => {
      try {
        const r = await fetch(`/api/status/${jobId}`);
        const d = await r.json();
        if (stop) return;
        setJob(d);
        if (d.status === "done" || d.status === "error") return;
      } catch {
        /* keep polling */
      }
      timer = setTimeout(tick, 2000);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [jobId]);

  const reset = () => {
    setStep(1);
    setStory(null);
    setJobId(null);
    setJob(null);
    setTopic("");
    setError("");
  };

  const card = "rounded-2xl border border-white/10 bg-white/5 p-5";
  const input =
    "w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none focus:border-violet-400";
  const btn =
    "rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">
          🎬 Story<span className="text-violet-400">Shorts</span>AI
        </h1>
        <p className="mt-1 text-sm text-white/60">Free, local 35-second Shorts for curious Indian kids</p>
      </header>

      {/* Stepper */}
      <ol className="mb-6 flex items-center justify-center gap-2 text-xs font-semibold">
        {["1 · Story Setup", "2 · Storyboard", "3 · Preview & Download"].map((label, i) => (
          <li
            key={label}
            className={`rounded-full px-4 py-1.5 ${
              step === i + 1 ? "bg-violet-500 text-white" : step > i + 1 ? "bg-violet-500/25 text-violet-200" : "bg-white/10 text-white/50"
            }`}
          >
            {label}
          </li>
        ))}
      </ol>

      {error && (
        <div className="mb-4 rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">⚠️ {error}</div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <section className="space-y-5">
          <div className={card}>
            <h2 className="mb-3 font-bold">Mode</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`rounded-xl border p-4 text-left transition ${
                    mode === m.id ? "border-violet-400 bg-violet-500/15" : "border-white/10 hover:border-white/30"
                  }`}
                >
                  <div className="text-lg font-bold">
                    {m.emoji} {m.label}
                  </div>
                  <div className="text-xs text-white/60">{m.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div className={`${card} grid gap-4 sm:grid-cols-2`}>
            <label className="block text-sm">
              <span className="mb-1 block font-bold">Language</span>
              <select className={input} value={language} onChange={(e) => changeLanguage(e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-bold">Voice (energetic, +8% rate)</span>
              <select className={input} value={voice} onChange={(e) => setVoice(e.target.value)}>
                {VOICE_OPTIONS[language].map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} · {v.id}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={card}>
            <h2 className="mb-1 font-bold">Image generation (Pollinations)</h2>
            <p className="mb-3 text-xs text-white/60">
              Pollinations now needs an API key. Get a free one at{" "}
              <a className="text-violet-300 underline" href="https://enter.pollinations.ai" target="_blank" rel="noreferrer">
                enter.pollinations.ai
              </a>
              . The key is saved only in this browser and sent to your local server, never stored in the database.
            </p>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="flex gap-2">
                <input
                  className={input}
                  type={showKey ? "text" : "password"}
                  placeholder="pk_... or sk_..."
                  value={pollKey}
                  onChange={(e) => savePollKey(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button onClick={() => setShowKey((v) => !v)} className={`${btn} shrink-0 bg-white/10 hover:bg-white/20`}>
                  {showKey ? "Hide" : "Show"}
                </button>
                <button
                  onClick={testKey}
                  disabled={keyCheck?.pending}
                  className={`${btn} shrink-0 bg-white/10 hover:bg-white/20`}
                >
                  {keyCheck?.pending ? "Testing…" : "Test key"}
                </button>
              </div>
              <select className={input} value={imageModel} onChange={(e) => saveImageModel(e.target.value)}>
                {IMAGE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    Model: {m.label}
                  </option>
                ))}
              </select>
            </div>
            {keyCheck && !keyCheck.pending && (
              <p className={`mt-2 break-words text-xs ${keyCheck.ok ? "text-emerald-300" : "text-red-300"}`}>
                {keyCheck.ok ? "✅ " : "❌ "}
                {keyCheck.message}
              </p>
            )}
            <p className="mt-2 text-xs text-white/40">Leave the box empty to use POLLINATIONS_API_KEY from .env.local.</p>
          </div>

          <div className={card}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">Topic / Idea</h2>
              <button
                onClick={suggest}
                disabled={!!busy}
                className={`${btn} bg-amber-400 text-black hover:bg-amber-300`}
              >
                {busy === "suggest" ? "Thinking…" : "✨ Auto-Suggest Viral Idea"}
              </button>
            </div>
            <textarea
              className={`${input} h-24`}
              placeholder="e.g. What if a tiny sparrow had to outsmart a hungry cat? (leave blank and Gemini will pick one)"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <div className="text-right">
            <button onClick={generate} disabled={!!busy} className={`${btn} bg-violet-500 hover:bg-violet-400`}>
              {busy === "story" ? "Writing your script…" : "Generate Storyboard →"}
            </button>
          </div>
        </section>
      )}

      {/* STEP 2 */}
      {step === 2 && story && (
        <section className="space-y-5">
          <div className={`${card} space-y-3`}>
            <label className="block text-sm">
              <span className="mb-1 block font-bold">Title</span>
              <input className={input} value={story.title} onChange={(e) => setStory({ ...story, title: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-bold">Main character look (repeated in every scene for consistency)</span>
              <div className="flex gap-2">
                <input
                  className={input}
                  value={story.character_description}
                  onChange={(e) => setStory({ ...story, character_description: e.target.value })}
                />
                <button onClick={applyCharacter} className={`${btn} shrink-0 bg-white/10 hover:bg-white/20`}>
                  Apply to all scenes
                </button>
              </div>
            </label>
            <p className="text-xs text-white/50">Moral: {story.moral}</p>
          </div>

          {story.scenes.map((sc, i) => (
            <div key={i} className={card}>
              <div className="mb-3 flex items-center gap-3 text-xs">
                <span className="rounded-lg bg-white/10 px-2 py-1 font-bold">Scene {i + 1}</span>
                <span className="text-white/50">
                  {fmt(i * SCENE_SEC)} – {fmt((i + 1) * SCENE_SEC)}
                </span>
                <span className={`rounded-full px-2 py-1 font-semibold ${beatColor[sc.beat] || ""}`}>{sc.beat}</span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block text-xs font-semibold text-white/70">
                  Narration ({sc.narration.trim().split(/\s+/).filter(Boolean).length} words, aim for 8–11)
                  <textarea
                    className={`${input} mt-1 h-28 font-normal`}
                    value={sc.narration}
                    onChange={(e) => updateScene(i, "narration", e.target.value)}
                  />
                </label>
                <label className="block text-xs font-semibold text-white/70">
                  Image prompt
                  <textarea
                    className={`${input} mt-1 h-28 font-normal`}
                    value={sc.image_prompt}
                    onChange={(e) => updateScene(i, "image_prompt", e.target.value)}
                  />
                </label>
              </div>
            </div>
          ))}

          <p className="text-xs text-white/50">
            The Pixar-style suffix (&ldquo;cute 3D Pixar animation style, vibrant rich colors…&rdquo;) is added automatically at render time.
            Images use model <b>{imageModel}</b>.
          </p>

          <div className="flex justify-between">
            <button onClick={() => setStep(1)} className={`${btn} bg-white/10 hover:bg-white/20`}>
              ← Back
            </button>
            <button onClick={render} disabled={!!busy} className={`${btn} bg-emerald-500 hover:bg-emerald-400`}>
              {busy === "render" ? "Starting…" : "🎬 Render Short"}
            </button>
          </div>
        </section>
      )}

      {/* STEP 3 */}
      {step === 3 && (
        <section className={`${card} mx-auto max-w-md text-center`}>
          {(!job || job.status === "queued" || job.status === "running") && (
            <>
              <h2 className="mb-1 text-lg font-bold">Rendering your Short…</h2>
              <p className="mb-4 text-sm text-white/70">{job?.message || "Starting…"}</p>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500 transition-all duration-700"
                  style={{ width: `${job?.progress ?? 1}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-white/50">{job?.progress ?? 0}% · usually 3–8 minutes. Keep this tab and the terminal open.</p>
            </>
          )}

          {job?.status === "error" && (
            <>
              <h2 className="mb-2 text-lg font-bold text-red-300">Render failed</h2>
              <pre className="mb-4 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/40 p-3 text-left text-xs text-red-200">
                {job.error}
              </pre>
              <div className="flex justify-center gap-3">
                <button onClick={() => setStep(2)} className={`${btn} bg-white/10 hover:bg-white/20`}>
                  ← Back to storyboard
                </button>
                <button onClick={() => setStep(1)} className={`${btn} bg-white/10 hover:bg-white/20`}>
                  Change API key / model
                </button>
              </div>
            </>
          )}

          {job?.status === "done" && (
            <>
              <h2 className="mb-3 text-lg font-bold">🎉 {story?.title || "Your Short"}</h2>
              <video
                key={jobId}
                className="mx-auto aspect-[9/16] max-h-[70vh] rounded-xl bg-black"
                src={`/api/video/${jobId}`}
                controls
                playsInline
              />
              <div className="mt-4 flex justify-center gap-3">
                <a
                  href={`/api/video/${jobId}?download=1`}
                  download
                  className={`${btn} bg-emerald-500 hover:bg-emerald-400`}
                >
                  ⬇️ Download MP4
                </a>
                <button onClick={reset} className={`${btn} bg-white/10 hover:bg-white/20`}>
                  Make another
                </button>
              </div>
              <p className="mt-3 text-xs text-white/50">Also saved in output/{jobId}/final.mp4</p>
            </>
          )}
        </section>
      )}
    </main>
  );
}