export const QUALITY_PRESETS = Object.freeze({
  high: {
    label: "High",
    pixelRatioCap: 1.75,
    bloom: true,
    bloomStrength: 0.44,
    bloomRadius: 0.32,
    bloomThreshold: 0.72,
    dustCount: 190,
    streakCount: 44,
    streaks: true,
    fogSprites: 10,
    roadLights: 12
  },
  medium: {
    label: "Medium",
    pixelRatioCap: 1.35,
    bloom: true,
    bloomStrength: 0.25,
    bloomRadius: 0.22,
    bloomThreshold: 0.80,
    dustCount: 110,
    streakCount: 24,
    streaks: true,
    fogSprites: 7,
    roadLights: 8
  },
  low: {
    label: "Low",
    pixelRatioCap: 1.0,
    bloom: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1,
    dustCount: 42,
    streakCount: 0,
    streaks: false,
    fogSprites: 4,
    roadLights: 5
  }
});

function mobileLike() {
  const coarse = globalThis.matchMedia?.("(pointer: coarse)")?.matches ?? false;
  const small = Math.min(globalThis.screen?.width || 1920, globalThis.screen?.height || 1080) < 760;
  const lowMem = typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 4;
  return coarse || small || lowMem;
}

function hardwareScore() {
  let score = 0;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory;

  if (cores >= 8) score += 2;
  else if (cores >= 6) score += 1;
  else if (cores <= 4) score -= 1;

  if (memory >= 8) score += 2;
  else if (memory >= 6) score += 1;
  else if (memory <= 4) score -= 1;

  if (mobileLike()) score -= 1;
  return score;
}

export function resolveInitialQuality() {
  const q = new URLSearchParams(location.search);
  const forced = q.get("quality");
  if (forced && QUALITY_PRESETS[forced]) return { tier: forced, forced: true };

  const score = hardwareScore();
  if (score >= 2) return { tier: "high", forced: false };
  if (score <= -1) return { tier: "low", forced: false };
  return { tier: "medium", forced: false };
}

export function qualityFromTier(tier) {
  return QUALITY_PRESETS[tier] || QUALITY_PRESETS.medium;
}

export class PerformanceGovernor {
  constructor({ initialTier="medium", forced=false, onChange=()=>{} }={}) {
    this.tier = initialTier;
    this.forced = forced;
    this.onChange = onChange;
    this.frames = 0;
    this.accum = 0;
    this.fps = 60;
    this.lowWindows = 0;
    this.cooldown = 0;
  }

  lowerTier() {
    if (this.tier === "high") return "medium";
    if (this.tier === "medium") return "low";
    return "low";
  }

  setTier(next, reason="manual") {
    if (!QUALITY_PRESETS[next] || next === this.tier) return;
    this.tier = next;
    this.lowWindows = 0;
    this.cooldown = 8;
    this.onChange(next, reason);
  }

  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return null;
    this.frames += 1;
    this.accum += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.accum < 1.0 - 1e-9) return null;

    const sample = this.frames / this.accum;
    this.fps = this.fps * 0.62 + sample * 0.38;
    this.frames = 0;
    this.accum = 0;

    if (!this.forced && this.cooldown <= 0) {
      if (sample < 46) this.lowWindows += 1;
      else this.lowWindows = 0;

      // Avoid running a costly bloom pass for eleven seconds on very slow GPUs.
      if (sample<24 && this.lowWindows>=2 && this.tier!=="low"){
        this.setTier("low","sustained-low-fps");
        return {fps:this.fps,changed:true,tier:this.tier};
      }
      if (this.lowWindows >= 3 && this.tier !== "low") {
        this.setTier(this.lowerTier(), "sustained-low-fps");
        return { fps: this.fps, changed: true, tier: this.tier };
      }
    }

    return { fps: this.fps, changed: false, tier: this.tier };
  }
}
