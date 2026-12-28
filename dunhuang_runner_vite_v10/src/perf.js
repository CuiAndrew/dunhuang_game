let state = {
  fps: 60,
  frameMs: 16.7,
  tier: "auto",
  note: ""
};

export function updatePerfHUD(next={}) {
  Object.assign(state, next);
}

export function initPerfHUD() {
  const q = new URLSearchParams(location.search);
  if (!q.has("perf")) return;

  const el = document.createElement("div");
  el.className = "perf-hud";
  document.getElementById("game").append(el);

  function draw() {
    el.textContent =
      `${String(state.tier).toUpperCase()} · ${state.fps.toFixed(0)} FPS · ${state.frameMs.toFixed(1)} ms` +
      (state.note ? ` · ${state.note}` : "");
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
