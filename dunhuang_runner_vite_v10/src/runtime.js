/** Small, renderer-independent rules shared by the runtime and regression tests. */
export class PauseReasons {
  constructor() { this._reasons = new Set(); }
  set(reason, active) { active ? this._reasons.add(reason) : this._reasons.delete(reason); }
  get paused() { return this._reasons.size > 0; }
  get reasons() { return [...this._reasons].sort(); }
  clearManual() { this._reasons.delete('manual'); }
}

export function frameTiming(previous, now) {
  const raw = (now - previous) / 1000;
  const wall = Number.isFinite(raw) && raw > 0 ? raw : 0;
  // FPS must use wall time. Only simulation is capped to avoid physics explosions.
  return { wall, simulation: Math.min(wall, 0.05) };
}
export function crossesPlayer(previousZ, nextZ, playerZ) {
  return previousZ < playerZ && nextZ >= playerZ;
}
export function sameLaneAtContact(playerX, objectX, tolerance = 1.55) {
  return Math.abs(playerX - objectX) < tolerance;
}
export function canEvade(kind, state, jumpHeight = 0) {
  if (kind === 'gate') return state === 'slide';
  return ['crate', 'rubble', 'brazier'].includes(kind) && state === 'jump' && jumpHeight >= 0.8;
}

// Only one obstacle per row. Never invite a player into its footprint.
export function clearLane(preferred, near, far, entities) {
  for (let offset=0; offset<3; offset++) {
    const lane=(preferred+offset)%3;
    if (!entities.some(({position,userData}) => userData.lane===lane &&
        position.z>=far-5 && position.z<=near+5)) return lane;
  }
  return null;
}

export function chaseGap(lives, previous, dt, boosted) {
  if (!lives) return 0;
  const limit=lives*3;
  return Math.min(limit, previous + dt*(boosted ? 3 : .44));
}

export function stepSpeed(distance, dashCooldown, stumble) {
  const pace=Math.min(21,15.7+distance*.004);
  return (pace+(dashCooldown>7 ? 3.6 : 0)) * (1-.32*Math.min(1,stumble));
}

// A swipe commits once, as soon as its primary axis is clear.
export function swipeDirection(dx,dy,width) {
  const threshold=Math.max(18,Math.min(28,width*.058));
  const x=Math.abs(dx), y=Math.abs(dy);
  if(x>=threshold && x>y*1.12) return dx>0?'right':'left';
  if(y>=threshold && y>x*1.12) return dy>0?'slide':'jump';
  return null;
}

// A single input slot prevents both lost landing inputs and chained auto-jumps.
export class ActionBuffer {
  pending=null;
  put(next,remaining) {
    if (remaining>0 && remaining<=.18) this.pending=next;
  }
  take() {
    const next=this.pending;
    this.pending=null;
    return next;
  }
}

// Pace is measured along the bridge, so a stumble cannot compress the next
// two hazards into one action. Max speed (including dash) is 24.6 units/s.
export function rowSpacing(distance,random) {
  return Math.max(31,42-distance*.012)+random*5;
}

export class ObstacleBag {
  constructor(){this.reset();}
  reset(){this.left=[];this.last='crate';}
  draw(random=Math.random) {
    if (!this.left.length) this.left=['crate','gate','rubble','brazier'];
    const index=Math.floor(random()*this.left.length);
    const pick=this.left[index]===this.last ? (index+1)%this.left.length : index;
    this.last=this.left.splice(pick,1)[0];
    return this.last;
  }
}
