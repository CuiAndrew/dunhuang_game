export function initQualityPanel() {
  if (!new URLSearchParams(location.search).has('qualityPanel')) return;
  const box = document.createElement('div');
  box.className='quality-panel';
  box.innerHTML='<b>画质</b>' + ['high','medium','low','auto'].map(tier =>
    `<button type="button" data-tier="${tier}">${tier}</button>`).join('');
  box.addEventListener('click', event => {
    const tier = event.target.dataset.tier;
    if (tier) globalThis.__APP__?.setQuality(tier);
  });
  document.getElementById('game').append(box);
}
