export const DESIGN = Object.freeze({
  width: 900,
  height: 1600,
  aspect: 900 / 1600
});

export const COMPOSITION = Object.freeze({
  camera: {
    fov: 41.5,
    position: [0, 6.15, 24.5],
    lookAt: [0, 2.4, -35.0],
    laneFollow: 1.22,
    runBob: 0.035,
    laneRoll: 0.0075,
    jumpKick: 0.16
  },
  player: {
    z: 4.6,
    y: 1.60,
    // Keep the supplied character proportions instead of stretching the
    // portrait vertically. The wider silhouette reads closer to the target
    // while leaving the silk ribbons room to breathe around the sprite.
    width: 4.18,
    height: 4.18 * 703 / 685,
    jumpWidth: 4.10,
    jumpHeight: 4.10 * 419 / 388,
    slideWidth: 3.65,
    slideHeight: 3.65 * 330 / 453,
    runFps: 11.5
  },
  road: {
    width: 13.8,
    length: 185,
    y: -0.57
  },
  // A single source path makes it quick to swap in another location/theme.
  background: { source: "./assets/art1/background/hero_scene.png" },
  fogDensity: 0.0096,
  bloom: {
    threshold: 0.72,
    strength: 0.44,
    radius: 0.32
  },
  presentation: {
    shadowOpacity: 0.36,
    tealRimOpacity: 0.15,
    goldRimOpacity: 0.078,
    shieldScale: 7.0,
    streakCount: 44
  },
  motion: {
    ribbonSegments: 26,
    ribbonLength: 4.15,
    ribbonOpacity: 0.12,
    dustSpeed: 1.12,
    coinSpin: 6.2,
    lotusPulse: 3.1,
    fogDrift: 0.36,
    brazierFlicker: 7.0
  },
  heroShot: {
    score: 328960,
    distance: 2317,
    coins: 576,
    entities: [
      ["coin", 1, -2.0],
      ["coin", 1, -8.0],
      ["coin", 1, -14.0],
      ["coin", 1, -20.0],
      ["coin", 0, -5.7],
      ["coin", 0, -12.5],
      ["lotus", 2, -17.0],
      ["rubble", 2, -5.4],
      ["brazier", 0, -18.0],
      ["gate", 1, -38.0]
    ]
  }
});
