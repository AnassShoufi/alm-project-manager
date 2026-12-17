// Persistent, deduplicated user-facing feedback for failed cloud synchronization.
const recent = new Map();
let banner;
function showSyncError(event) {
  const message = String(event?.detail?.message || 'Unknown synchronization error');
  const now = Date.now();
  const last = recent.get(message) || 0;
  if (now - last < 8000) return;
  recent.set(message, now);
  if (!banner) {
    banner = document.createElement('section');
    banner.id = 'alm-cloud-sync-warning';
    banner.setAttribute('role', 'alert');
    banner.setAttribute('aria-live', 'assertive');
    banner.style.cssText = 'position:sticky;top:0;z-index:100000;margin:0 0 12px;padding:12px 16px;border:1px solid #b45309;border-radius:8px;background:#fff7ed;color:#7c2d12;font:600 13px/1.5 Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.08)';
    const host = document.getElementById('pageContent') || document.querySelector('main') || document.body;
    host.prepend(banner);
  }
  const line = document.createElement('div');
  line.textContent = 'CLOUD SAVE FAILED — Your latest change may exist only in this browser. Do not close this page until the issue is resolved. Details: ' + message;
  banner.append(line);
  while (banner.children.length > 4) banner.firstElementChild.remove();
}
window.addEventListener('alm:sync-error', showSyncError);
window.addEventListener('alm:sync-success', () => {
  if (banner) {
    const line = document.createElement('div');
    line.textContent = 'Cloud synchronization completed successfully. Confirm that all pending changes have been saved before leaving this page.';
    line.style.color = '#166534';
    banner.append(line);
  }
});
