// Persistent, deduplicated user-facing feedback for failed cloud synchronization.
const recent = new Map();
let banner;
function showSyncError(event) {
  const message = String(event?.detail?.message || 'Unknown synchronization error');
  const read = event?.detail?.operation === 'download';
  const key = (read ? 'read:' : 'write:') + message;
  const now = Date.now();
  const last = recent.get(key) || 0;
  if (now - last < 8000) return;
  recent.set(key, now);
  if (!banner || banner.isConnected === false) {
    banner = document.createElement('section');
    banner.id = 'alm-cloud-sync-warning';
    banner.setAttribute('role', 'alert');
    banner.setAttribute('aria-live', 'assertive');
    banner.style.cssText = 'position:sticky;top:0;z-index:100000;margin:0 0 12px;padding:12px 16px;border:1px solid #b45309;border-radius:8px;background:#fff7ed;color:#7c2d12;font:600 13px/1.5 Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.08)';
    const host = document.querySelector('main') || document.getElementById('pageContent') || document.body;
    host.prepend(banner);
  }
  const line = document.createElement('div');
  line.textContent = event?.detail?.operation==='cleanup' ? 'File record removed. Storage cleanup failed — '+message : read ? 'ATTACHMENT DOWNLOAD FAILED — ' + message + '. Other files will continue loading.' : 'CLOUD SAVE FAILED — Your latest change may exist only in this browser. Do not close this page until the issue is resolved. Details: ' + message;
  banner.append(line);
  while (banner.children.length > 4) banner.firstElementChild.remove();
}
window.addEventListener('alm:sync-error', showSyncError);

let offlineNotice;
function paintNetworkState(){
  if(!window.almSession || globalThis.navigator?.onLine!==false){
    offlineNotice?.remove();
    offlineNotice=null;
    return;
  }
  if(offlineNotice)return;
  offlineNotice=document.createElement('div');
  offlineNotice.setAttribute('role','alert');
  offlineNotice.style.cssText='background:#fff4d6;color:#713b00;padding:12px 18px;position:sticky;top:0;z-index:1501';
  offlineNotice.textContent='Offline. Cloud saving is unavailable. Keep this page open and verify your changes after reconnecting.';
  document.querySelector('main')?.prepend(offlineNotice);
}
for(const name of ['online','offline','alm:authenticated'])window.addEventListener(name,paintNetworkState);
window.addEventListener('alm:signed-out',()=>{
  recent.clear();
  banner?.remove();
  banner=null;
  offlineNotice?.remove();
  offlineNotice=null;
});
