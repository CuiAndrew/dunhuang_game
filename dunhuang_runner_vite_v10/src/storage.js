// Keep the v9 key: upgrading must not erase the player's scores or preferences.
const KEY = 'dunhuang_runner_profile_v1';
const counter = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
  ? Math.min(Math.floor(value), Number.MAX_SAFE_INTEGER) : 0;
const defaults = () => ({
  bestScore: 0, bestDistance: 0, totalCoins: 0, runs: 0, tutorialSeen: false,
  settings: { music: true, sfx: true, vibration: true }
});
export function loadProfile() {
  const result = defaults();
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return result;
    for (const key of ['bestScore', 'bestDistance', 'totalCoins', 'runs']) result[key] = counter(parsed[key]);
    result.tutorialSeen = parsed.tutorialSeen === true;
    for (const key of Object.keys(result.settings)) {
      if (typeof parsed.settings?.[key] === 'boolean') result.settings[key] = parsed.settings[key];
    }
  } catch { /* Disabled storage / corrupt records must not prevent play. */ }
  return result;
}
export function saveProfile(profile) {
  try { localStorage.setItem(KEY, JSON.stringify(profile)); return true; }
  catch { return false; }
}
