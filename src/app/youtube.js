"use client";

import { useEffect, useState } from "react";

export function YouTubeHeaderBadge() {
  const [status, setStatus] = useState({ loading: true, connected: false, channelTitle: null });

  useEffect(() => {
    fetch("/api/youtube/status")
      .then((r) => r.json())
      .then((d) => setStatus({ loading: false, connected: d.connected, channelTitle: d.channelTitle }))
      .catch(() => setStatus({ loading: false, connected: false, channelTitle: null }));
  }, []);

  const disconnect = async () => {
    await fetch("/api/youtube/status", { method: "DELETE" });
    setStatus({ loading: false, connected: false, channelTitle: null });
  };

  if (status.loading) {
    return <span className="mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-xs text-white/50">Checking YouTube…</span>;
  }

  if (status.connected) {
    return (
      <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs text-emerald-200">
        <span>📺 Connected: <b>{status.channelTitle}</b></span>
        <button
          onClick={disconnect}
          className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70 hover:bg-white/20 hover:text-white"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <a
        href="/api/youtube/auth"
        className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
      >
        ▶ Connect YouTube Channel
      </a>
    </div>
  );
}

export function YouTubeUploadBox({ jobId, story, topic }) {
  const [connected, setConnected] = useState(false);
  const [channelTitle, setChannelTitle] = useState("");
  const [title, setTitle] = useState(story?.title || topic || "AI Story Short");
  const [privacy, setPrivacy] = useState("private");
  const [schedule, setSchedule] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/youtube/status")
      .then((r) => r.json())
      .then((d) => {
        setConnected(Boolean(d.connected));
        setChannelTitle(d.channelTitle || "");
      })
      .catch(() => {});
  }, []);

  const handleUpload = async () => {
    setUploading(true);
    setErr("");
    try {
      const narration = story?.scenes?.map((s) => s.narration).join(" ") || "";
      const description = `${narration}\n\nMoral: ${story?.moral || ""}`.trim();
      const publishAt = schedule ? new Date(schedule).toISOString() : null;

      const r = await fetch("/api/youtube/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          title,
          description,
          privacyStatus: privacy,
          publishAt,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Upload failed");
      setUploadedUrl(d.url);
    } catch (e) {
      setErr(e.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-white/10 bg-black/30 p-4 text-left">
      <h3 className="mb-2 text-sm font-bold text-white">📺 Publish to YouTube Shorts</h3>

      {!connected ? (
        <div className="text-center">
          <p className="mb-2 text-xs text-white/60">Connect your YouTube channel to upload or schedule directly.</p>
          <a
            href="/api/youtube/auth"
            className="inline-block rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
          >
            ▶ Connect YouTube Channel
          </a>
        </div>
      ) : uploadedUrl ? (
        <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3 text-center text-xs text-emerald-200">
          <p className="mb-2 font-semibold">✅ Uploaded to {channelTitle}!</p>
          <a href={uploadedUrl} target="_blank" rel="noreferrer" className="underline">
            Open Short on YouTube ↗
          </a>
        </div>
      ) : (
        <div className="space-y-2.5 text-xs">
          <label className="block">
            <span className="mb-1 block text-white/70">Short Title (#Shorts added automatically)</span>
            <input
              className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-white outline-none focus:border-violet-400"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-white/70">Visibility</span>
              <select
                className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-white outline-none focus:border-violet-400"
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value)}
                disabled={Boolean(schedule)}
              >
                <option value="private">Private</option>
                <option value="unlisted">Unlisted</option>
                <option value="public">Public</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-white/70">Schedule (Optional)</span>
              <input
                type="datetime-local"
                className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-white outline-none focus:border-violet-400"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
              />
            </label>
          </div>

          {err && <p className="text-red-300">⚠️ {err}</p>}

          <button
            onClick={handleUpload}
            disabled={uploading}
            className="w-full rounded-xl bg-red-600 py-2 font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
          >
            {uploading ? "Uploading to YouTube…" : schedule ? "⏰ Schedule Short" : "🚀 Upload Short to YouTube"}
          </button>
        </div>
      )}
    </div>
  );
}
