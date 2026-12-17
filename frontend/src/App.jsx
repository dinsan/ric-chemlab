import { useEffect, useRef, useState } from "react";
import LabScene, { phColor } from "./LabScene.jsx";
import { useLab } from "./useLab.js";

const AMOUNTS = [{ label: "Drop", n: 80 }, { label: "Beaker", n: 500 }, { label: "Flood", n: 1200 }];
const PRESETS = [
  { name: "Rain water test", desc: "Check pH, minerals & clarity", clear: true, pours: [["rain", 500]] },
  { name: "River water test", desc: "Sediment & dissolved hardness", clear: true, pours: [["river", 500]] },
  { name: "Salt water test", desc: "High conductivity & hardness", clear: true, pours: [["nacl", 500]] },
  { name: "Sea water test", desc: "Compare against river water", clear: true, pours: [["seawater", 500]] },
  { name: "Fizzing reaction", desc: "Baking soda + acid releases CO2", clear: true, pours: [["water", 500], ["bicarbonate", 300], ["hcl", 300]] },
  { name: "Vinegar fizz", desc: "Acetic acid + baking soda", clear: true, pours: [["water", 500], ["acetic", 300], ["bicarbonate", 300]] },
  { name: "Weak-acid neutralise", desc: "Acetic acid + sodium hydroxide", clear: true, pours: [["water", 500], ["acetic", 300], ["naoh", 300]] },
  { name: "Ammonia neutralise", desc: "Ammonia + hydrochloric acid", clear: true, pours: [["water", 500], ["ammonia", 300], ["hcl", 300]] },
  { name: "Hard-water scale", desc: "Calcium chloride + sodium carbonate", clear: true, pours: [["mineral", 500], ["cacl2", 300], ["carbonate", 300]] },
  { name: "Neutralise", desc: "Water · HCl · NaOH", pours: [["water", 500], ["hcl", 300], ["naoh", 300]] },
  { name: "Precipitate", desc: "CuSO₄ · NaOH", pours: [["cuso4", 400], ["naoh", 400]] },
  { name: "Oil & water", desc: "Immiscible layers", pours: [["water", 600], ["oil", 300]] },
];

export default function App() {
  const { frameRef, init, stats, status, send } = useLab();
  const [amount, setAmount] = useState(500);
  const [stir, setStir] = useState(0);
  const [heat, setHeat] = useState(25);
  const [view, setView] = useState("natural");
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [log, setLog] = useState([]);
  const [pours, setPours] = useState([]);
  const [fileMessage, setFileMessage] = useState("");
  const sceneRef = useRef(null);
  const loadInputRef = useRef(null);
  const pourTimersRef = useRef([]);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.target?.tagName === "INPUT") return;
      if (event.code === "Space") {
        event.preventDefault();
        setPaused((value) => { send({ type: "pause", value: !value }); return !value; });
      }
      if (event.key.toLowerCase() === "p") setView((value) => value === "ph" ? "natural" : "ph");
      if (event.key.toLowerCase() === "c") send({ type: "clear" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [send]);

  useEffect(() => () => pourTimersRef.current.forEach(clearTimeout), []);

  if (!init) {
    return (
      <div className="boot">
        <h1>ChemLab 3D</h1>
        <p>{status === "offline" ? "Can’t reach the simulation server. Start the backend with ./run_backend.sh" : "Connecting to the simulation server…"}</p>
      </div>
    );
  }

  const total = stats?.particles || 0;
  const ph = stats?.ph;
  const phCss = ph == null ? "#999" : "#" + phColor(ph).getHexString();
  const phLabel = ph == null ? "No aqueous reading" : ph < 6.5 ? "Acidic" : ph > 7.5 ? "Alkaline" : "Neutral";
  const formatTime = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  const addSpecies = (species, amount, label) => {
    send({ type: "add", species, amount });
    const reagent = init.species.find((s) => s.id === species);
    if (reagent?.addable) setPours((items) => [...items, { key: reagent.key, amount }]);
    setLog((items) => [{ text: `Added ${label || species} (${amount})`, time: formatTime(elapsed) }, ...items].slice(0, 8));
  };
  const cancelScheduledPours = () => {
    pourTimersRef.current.forEach(clearTimeout);
    pourTimersRef.current = [];
  };
  const runPreset = (preset) => {
    cancelScheduledPours();
    if (preset.clear) {
      send({ type: "clear" });
      setElapsed(0);
      setLog([]);
      setPours([]);
    }
    const ids = Object.fromEntries(init.species.map((s) => [s.key, s.id]));
    pourTimersRef.current = preset.pours.map(([key, amount], i) => setTimeout(() => {
      const species = init.species.find((s) => s.key === key);
      if (species) addSpecies(ids[key], amount, species.name);
    }, i * 220));
  };
  const undo = () => {
    send({ type: "undo" });
    setPours((items) => items.slice(0, -1));
    setLog((items) => [{ text: "Undid last pour", time: formatTime(elapsed) }, ...items].slice(0, 8));
  };
  const saveExperiment = () => {
    const experiment = {
      format: "chemlab-experiment",
      version: 1,
      savedAt: new Date().toISOString(),
      pours,
      controls: { stir, heat, speed, view, paused },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(experiment, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "chemlab-experiment.json";
    link.click();
    URL.revokeObjectURL(url);
    setFileMessage("Experiment recipe saved. Loading it will replay the pours from the beginning.");
  };
  const loadExperiment = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const experiment = JSON.parse(await file.text());
      const available = new Set(init.species.filter((s) => s.addable).map((s) => s.key));
      const validNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
      const controls = experiment?.controls;
      if (experiment?.format !== "chemlab-experiment" || experiment.version !== 1 ||
          !Array.isArray(experiment.pours) || experiment.pours.length > 128 ||
          !experiment.pours.every((pour) => available.has(pour?.key) && Number.isInteger(pour.amount) && pour.amount >= 1 && pour.amount <= 1500) ||
          !controls || !validNumber(controls.stir, 0, 1) || !validNumber(controls.heat, 10, 80) ||
          !validNumber(controls.speed, 0.25, 3) || !["natural", "ph"].includes(controls.view) ||
          typeof controls.paused !== "boolean") {
        throw new Error("This file is not a valid ChemLab experiment.");
      }

      cancelScheduledPours();
      send({ type: "clear" });
      setPours([]);
      setLog([]);
      setElapsed(0);
      setStir(controls.stir);
      setHeat(controls.heat);
      setSpeed(controls.speed);
      setView(controls.view);
      setPaused(controls.paused);
      send({ type: "stir", value: controls.stir });
      send({ type: "heat", value: controls.heat });
      send({ type: "speed", value: controls.speed });
      send({ type: "pause", value: controls.paused });

      const ids = Object.fromEntries(init.species.map((s) => [s.key, s.id]));
      pourTimersRef.current = experiment.pours.map((pour, i) => setTimeout(() => {
        const species = init.species.find((s) => s.key === pour.key);
        if (species) addSpecies(ids[pour.key], pour.amount, species.name);
      }, i * 220));
      setFileMessage(`Loaded ${file.name}; replaying ${experiment.pours.length} pour${experiment.pours.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setFileMessage(error instanceof Error ? error.message : "Could not load this experiment file.");
    }
  };
  const exportExperiment = () => {
    const data = { elapsed, temperature: stats?.temp, ph, conductivity: stats?.conductivity, hardness: stats?.hardness, turbidity: stats?.turbidity, particles: total, reactions: stats?.reactions, log };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = "chemlab-experiment.json"; link.click(); URL.revokeObjectURL(url);
  };
  const screenshot = () => {
    const canvas = document.querySelector(".scene canvas");
    if (!canvas) return;
    const link = document.createElement("a"); link.download = "chemlab-snapshot.png"; link.href = canvas.toDataURL("image/png"); link.click();
  };

  return (
    <div className="app">
      <LabScene frameRef={frameRef} init={init} viewMode={view} stir={stir} />

      <header className="title">
        <h1>ChemLab 3D</h1>
        <span className="engine">{init.engine}</span>
      </header>

      <aside className="panel">
        <section>
          <h2>Pour into the beaker</h2>
          <div className="seg">
            {AMOUNTS.map((a) => (
              <button key={a.n} className={amount === a.n ? "on" : ""} onClick={() => setAmount(a.n)}>{a.label}</button>
            ))}
          </div>
          <div className="reagents">
            {init.species.filter((s) => s.addable).map((s) => (
              <button key={s.id} className="reagent" onClick={() => addSpecies(s.id, amount, s.name)} title={s.note}>
                <i style={{ background: s.color }} />
                <span><b>{s.name}</b><small>{s.formula}</small></span>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h2>Experiment presets</h2>
          <div className="presets">
            {PRESETS.map((preset) => <button key={preset.name} onClick={() => runPreset(preset)}><b>{preset.name}</b><small>{preset.desc}</small></button>)}
          </div>
        </section>

        <section>
          <h2>Save or load experiment</h2>
          <div className="row">
            <button onClick={saveExperiment}>Save recipe</button>
            <button onClick={() => loadInputRef.current?.click()}>Load recipe</button>
            <input ref={loadInputRef} className="file-input" type="file" accept=".json,application/json" onChange={loadExperiment} />
          </div>
          <p className="hint">Recipes save pours and bench settings, then replay them from the start when loaded.</p>
          {fileMessage && <p className="file-message" role="status">{fileMessage}</p>}
        </section>

        <section>
          <h2>Bench controls</h2>
          <label>Stirring <output>{Math.round(stir * 100)}%</output>
            <input type="range" min="0" max="1" step="0.05" value={stir} onChange={(e) => { const v = +e.target.value; setStir(v); send({ type: "stir", value: v }); }} />
          </label>
          <label>Hot plate <output>{heat} °C</output>
            <input type="range" min="10" max="80" step="1" value={heat} onChange={(e) => { const v = +e.target.value; setHeat(v); send({ type: "heat", value: v }); }} />
          </label>
          <label>Simulation speed <output>{speed}×</output>
            <input type="range" min="0.25" max="3" step="0.25" value={speed} onChange={(e) => { const v = +e.target.value; setSpeed(v); send({ type: "speed", value: v }); }} />
          </label>
          <div className="row">
            <button onClick={() => { setPaused(!paused); send({ type: "pause", value: !paused }); }}>{paused ? "Resume" : "Pause"}</button>
            <button onClick={() => setView(view === "ph" ? "natural" : "ph")}>{view === "ph" ? "Real colours" : "pH view"}</button>
            <button onClick={undo}>Undo pour</button>
            <button onClick={screenshot}>Snapshot</button>
            <button onClick={exportExperiment}>Export</button>
            <button onClick={() => document.documentElement.requestFullscreen?.()}>Fullscreen</button>
            <button className="danger" onClick={() => { cancelScheduledPours(); send({ type: "clear" }); setHeat(25); setElapsed(0); setLog([]); setPours([]); }}>Empty beaker</button>
          </div>
        </section>

        <section>
          <h2>Readings</h2>
          <div className="readings">
            <div><small>pH · {phLabel}</small><strong style={{ color: phCss }}>{ph == null ? "–" : ph.toFixed(1)}</strong></div>
            <div><small>Temperature</small><strong>{stats ? stats.temp.toFixed(1) : "–"} °C</strong></div>
            <div><small>Conductivity</small><strong>{stats?.conductivity == null ? "–" : `${stats.conductivity.toLocaleString()} μS/cm`}</strong></div>
            <div><small>Hardness</small><strong>{stats?.hardness == null ? "–" : `${stats.hardness.toFixed(1)} mg/L`}</strong></div>
            <div><small>Turbidity</small><strong>{stats?.turbidity == null ? "–" : `${stats.turbidity.toFixed(1)} NTU`}</strong></div>
            <div><small>Particles</small><strong>{total}</strong></div>
            <div><small>Reactions</small><strong>{stats?.reactions ?? 0}</strong></div>
            <div><small>Density</small><strong>{stats?.compression ?? "–"}</strong></div>
            <div><small>Performance</small><strong>{stats?.fps ?? "–"} fps</strong></div>
          </div>
          <div className="experiment-meta"><span>Experiment time <b>{formatTime(elapsed)}</b></span><span>{paused ? "Paused" : "Running"} · {speed}×</span></div>
          {total === 0 ? (
            <p className="hint">The beaker is empty. Pour some water first, then add reagents.</p>
          ) : (
            <ul className="mix">
              {init.species.filter((s) => stats?.counts?.[s.id]).map((s) => (
                <li key={s.id}>
                  <i style={{ background: s.color }} />
                  <span>{s.name}</span>
                  <em>{Math.round((100 * stats.counts[s.id]) / total)}%</em>
                </li>
              ))}
            </ul>
          )}
          {log.length > 0 && <><h3>Activity</h3><ul className="activity">{log.map((item, i) => <li key={`${item.time}-${i}`}><time>{item.time}</time><span>{item.text}</span></li>)}</ul></>}
        </section>

        <section>
          <h2>Reactions to try</h2>
          <ul className="rx">
            {init.reactions.map((r, i) => (<li key={i}><b>{r.name}</b><code>{r.equation}</code></li>))}
          </ul>
          <p className="hint">Drag to orbit, scroll to zoom. Heating speeds up reactions and thins the liquid. CO2 bubbles rise and escape at the rim.</p>
        </section>
      </aside>
    </div>
  );
}
