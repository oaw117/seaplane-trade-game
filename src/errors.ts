// Keeps a short log of anything that goes wrong, so it can be copied from Settings and reported.

const KEY = 'seaplane-error-log';

export function logError(e: unknown) {
  const msg = e instanceof Error ? `${e.message} @ ${(e.stack ?? '').split('\n').slice(1, 3).join(' / ')}` : String(e);
  console.error('[seaplane]', e);
  try {
    const log: string[] = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    log.push(`${new Date().toISOString()} ${msg}`);
    localStorage.setItem(KEY, JSON.stringify(log.slice(-20)));
  } catch {
    // storage full or blocked: nothing more we can do
  }
}

export function errorLog(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function clearErrorLog() {
  localStorage.removeItem(KEY);
}

window.addEventListener('error', (ev) => logError(ev.error ?? ev.message));
window.addEventListener('unhandledrejection', (ev) => logError(ev.reason));
