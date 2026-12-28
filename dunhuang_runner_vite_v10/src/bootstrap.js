/** Loading lifecycle independent of the renderer so failures remain actionable. */
export function showFailure(message, documentRef = document) {
  globalThis.__GAME_READY__ = false;
  globalThis.__GAME_ERROR__ = String(message || '启动失败');
  const loader = documentRef.getElementById('loadingScreen');
  loader.hidden = false;
  loader.classList.remove('done');
  loader.classList.add('failed');
  documentRef.getElementById('loadingLabel').textContent = globalThis.__GAME_ERROR__;
  documentRef.getElementById('retryLoad').hidden = false;
  documentRef.getElementById('loadHelp').hidden = false;
}
export async function bootApplication({ initialize, afterReady = async () => {},
  documentRef = document, timeoutMs = 45000 } = {}) {
  globalThis.__GAME_READY__ = false;
  globalThis.__GAME_ERROR__ = null;
  let highest = 0, finished = false, timeout;
  const progress = ({ progress: value = 0, text } = {}) => {
    if (finished) return;
    const number = Number.isFinite(value) ? value : 0;
    highest = Math.max(highest, Math.min(1, Math.max(0, number)));
    documentRef.getElementById('loadingBar').style.width = `${Math.round(highest * 100)}%`;
    if (text) documentRef.getElementById('loadingLabel').textContent = text;
  };
  try {
    const app = await Promise.race([
      (async () => { const result = await initialize(progress); await afterReady(result); return result; })(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('加载超时。请检查资源是否完整，点击重新载入。')), timeoutMs); })
    ]);
    progress({ progress:1, text:'准备完成' });
    finished = true;
    globalThis.__APP__ = app;
    documentRef.getElementById('loadingScreen').hidden = true;
    globalThis.__GAME_READY__ = true;
    return app;
  } catch (error) {
    finished = true;
    showFailure(error?.message || error, documentRef);
    return null;
  } finally { clearTimeout(timeout); }
}
