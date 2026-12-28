import './styles.css';
import { bootApplication, showFailure } from './bootstrap.js';
import { initComparison } from './compare.js';
import { initPerfHUD } from './perf.js';
import { initQualityPanel } from './quality-panel.js';

// A failed renderer/module load is caught by bootstrap instead of leaving a spinner.
const query = new URLSearchParams(location.search);
if (query.has('shot')) document.documentElement.classList.add('screenshot-mode');
if (query.has('compare')) document.documentElement.classList.add('compare-mode');
document.getElementById('retryLoad').onclick = () => location.reload();
window.addEventListener('game-fatal', event => showFailure(event.detail));
window.addEventListener('error', event => {
  if (globalThis.__GAME_READY__) showFailure(`运行异常：${event.message}`);
});

await bootApplication({
  initialize: async progress => {
    progress({progress:.02,text:'初始化敦煌世界…'});
    const { initGame } = await import('./game.js');
    return initGame(progress);
  },
  afterReady: async () => {
    await initComparison();
    initPerfHUD();
    initQualityPanel();
  }
});
