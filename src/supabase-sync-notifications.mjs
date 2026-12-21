// Persistent, deduplicated user-facing feedback for failed cloud synchronization.

let banner;
function showSyncError(event) {
  const message = String(event?.detail?.message || 'Unknown synchronization error');
  const read = event?.detail?.operation === 'download';
  const key = (read ? 'read:' : 'write:') + message;
  const scope=event?.detail?.scope;
  if(banner && banner.isConnected!==false &&
    Array.from(banner.children).some(line=>line.syncKey===key&&line.syncScope===scope))return;
  if (!banner || banner.isConnected === false) {
    banner = document.createElement('section');
    banner.id = 'alm-cloud-sync-warning';
    banner.setAttribute('role', 'alert');
    banner.setAttribute('aria-live', 'assertive');
    banner.style.cssText = 'position:sticky;top:0;z-index:100000;margin:0 0 12px;padding:12px 16px;border:1px solid #b45309;border-radius:8px;background:#fff7ed;color:#7c2d12;font:600 13px/1.5 Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.08)';
    const host = document.getElementById('pageContent') || document.querySelector('main') || document.body;
    host.prepend(banner);
  }
  const line = document.createElement('div');
  line.syncKey=key;line.syncScope=scope;
  line.textContent = read ? 'ATTACHMENT DOWNLOAD FAILED — ' + message + '. Other files will continue loading.' : 'CLOUD SAVE FAILED — Your latest change may exist only in this browser. Do not close this page until the issue is resolved. Details: ' + message;
  banner.append(line);
  while (banner.children.length > 4) banner.firstElementChild.remove();
}
window.addEventListener('alm:sync-error', showSyncError);

window.addEventListener('alm:sync-verified',event=>{
 const scope=event.detail?.scope;
 if(!scope||!banner)return;
 for(const line of Array.from(banner.children))if(line.syncScope===scope)line.remove();
 if(!banner.children.length){banner.remove();banner=undefined}
});
