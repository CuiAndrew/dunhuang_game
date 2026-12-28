export async function initComparison() {
  const q = new URLSearchParams(location.search);
  const enabled = q.has("compare");
  if (!enabled) return;
  document.documentElement.classList.add("compare-mode");

  const game = document.getElementById("game");
  const overlay = document.createElement("img");
  overlay.className = "compare-target";
  overlay.src = "./reference/final_target.png";
  overlay.alt = "";
  overlay.style.opacity = "0.5";

  const controls = document.createElement("div");
  controls.className = "compare-controls";
  controls.innerHTML = `
    <span>目标图</span>
    <input aria-label="目标图透明度" type="range" min="0" max="100" value="50">
    <button type="button" data-mode="normal">普通</button>
    <button type="button" data-mode="difference">差异</button>
    <button type="button" data-hide="1">隐藏</button>
  `;

  game.append(overlay, controls);

  const range = controls.querySelector("input");
  range.addEventListener("input", () => {
    overlay.style.opacity = String(Number(range.value) / 100);
  });

  controls.querySelector('[data-mode="normal"]').onclick = () => {
    overlay.style.mixBlendMode = "normal";
  };
  controls.querySelector('[data-mode="difference"]').onclick = () => {
    overlay.style.mixBlendMode = "difference";
  };
  controls.querySelector('[data-hide]').onclick = () => {
    const hidden = overlay.style.display === "none";
    overlay.style.display = hidden ? "" : "none";
    controls.querySelector('[data-hide]').textContent = hidden ? "隐藏" : "显示";
  };

  await overlay.decode();
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyC") {
      overlay.style.display = overlay.style.display === "none" ? "" : "none";
    }
  });
}
