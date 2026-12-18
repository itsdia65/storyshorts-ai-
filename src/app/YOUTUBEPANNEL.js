export function AutoPilotCard() {
  const [cfg, setCfg] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    fetch("/api/autopilot")
      .then((r) => r.json())
      .then(setCfg)
      .catch(() => {});
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  const save = async (next) => {
    setSaving(true);
    setCfg(next);
    await fetch("/api/autopilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    setSaving(false);
  };

  const runNow = async () => {
    await fetch("/api/autopilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "run_now" }),
    });
    load();
  };

  if (!cfg) return null;

  return (
    <div className="mx-auto mt-4 max-w-xl rounded-2xl border border-white/10 bg-white/5 p-4 text-left text-xs">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-sm font-bold text-white">🤖 Daily YouTube Auto-Pilot</span>
          <p className="text-white/50">Auto-creates & uploads 1 Short daily while this server is open</p>
        </div>
        <button
          onClick={() => save({ ...cfg, enabled: cfg.enabled ? 0 : 1 })}
          className={`rounded-full px-3.5 py-1.5 font-bold transition ${
            cfg.enabled ? "bg-emerald-500 text-black" : "bg-white/10 text-white/70"
          }`}
        >
          {cfg.enabled ? "ON" : "OFF"}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <label>
          <span className="mb-1 block text-white/60">Daily Time</span>
          <input
            type="time"
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 text-white"
            value={cfg.run_time}
            onChange={(e) => save({ ...cfg, run_time: e.target.value })}
          />
        </label>

        <label>
          <span className="mb-1 block text-white/60">Language</span>
          <select
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 text-white"
            value={cfg.language}
            onChange={(e) => save({ ...cfg, language: e.target.value })}
          >
            <option value="hinglish">Hinglish</option>
            <option value="hindi">Hindi</option>
            <option value="english">English</option>
          </select>
        </label>

        <label>
          <span className="mb-1 block text-white/60">Visibility</span>
          <select
            className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1.5 text-white"
            value={cfg.privacy}
            onChange={(e) => save({ ...cfg, privacy: e.target.value })}
          >
            <option value="public">Public</option>
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
          </select>
        </label>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="truncate text-white/60">{saving ? "Saving…" : cfg.last_status || "Ready"}</span>
        <button
          onClick={runNow}
          className="shrink-0 rounded-lg bg-violet-500 px-3 py-1.5 font-semibold text-white hover:bg-violet-400"
        >
          ⚡ Run 1 Short Now
        </button>
      </div>
    </div>
  );
}
