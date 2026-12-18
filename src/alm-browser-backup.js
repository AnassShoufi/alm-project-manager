
(function(){
  'use strict';
  const KNOWN_DB_NAMES = [
    'ALM_Documents_Files',
    'ALM_Drawings_Files',
    'ALM_Reports_Files',
    'ALM_Variation_Files',
    'ALM_Tenders_Files'
  ];
  const toggle = document.getElementById('almDataSafetyToggle');
  const card = document.getElementById('almDataSafetyCard');
  const status = document.getElementById('almDataSafetyStatus');
  const exportBtn = document.getElementById('almCreateBackupBtn');
  const restoreBtn = document.getElementById('almRestoreBackupBtn');
  const fileInput = document.getElementById('almRestoreBackupInput');
  let busy = false;

  function setStatus(message, isError){
    status.textContent = message;
    status.style.color = isError ? '#b42318' : '#176b3a';
  }
  function setBusy(value){
    busy = value;
    exportBtn.disabled = value;
    restoreBtn.disabled = value;
    exportBtn.textContent = value ? 'Please wait…' : 'Export Browser Backup';
  }
  toggle.addEventListener('click', function(){
    if(almIsProjectManager()) return;
    const opening = card.style.display !== 'block';
    card.style.display = opening ? 'block' : 'none';
    toggle.setAttribute('aria-expanded', String(opening));
  });

  function arrayBufferToBase64(buffer){
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for(let i=0;i<bytes.length;i+=chunkSize){
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i+chunkSize));
    }
    return btoa(binary);
  }
  function base64ToArrayBuffer(base64){
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  async function packValue(value, seen){
    if(value === null || typeof value !== 'object') return value;
    if(value instanceof Blob){
      return {
        __almBackupType: value instanceof File ? 'File' : 'Blob',
        mimeType: value.type || '',
        fileName: value instanceof File ? value.name : null,
        lastModified: value instanceof File ? value.lastModified : null,
        dataBase64: arrayBufferToBase64(await value.arrayBuffer())
      };
    }
    if(value instanceof ArrayBuffer){
      return {__almBackupType:'ArrayBuffer', dataBase64:arrayBufferToBase64(value)};
    }
    if(ArrayBuffer.isView(value)){
      return {__almBackupType:'TypedArray', constructorName:value.constructor.name, dataBase64:arrayBufferToBase64(value.buffer.slice(value.byteOffset, value.byteOffset+value.byteLength))};
    }
    if(value instanceof Date) return {__almBackupType:'Date', value:value.toISOString()};
    if(seen.has(value)) throw new Error('Circular data was found; backup stopped to avoid an incomplete file.');
    seen.add(value);
    let result;
    if(Array.isArray(value)){
      result = [];
      for(const item of value) result.push(await packValue(item, seen));
    }else{
      result = {};
      for(const key of Object.keys(value)) result[key] = await packValue(value[key], seen);
    }
    seen.delete(value);
    return result;
  }
  async function unpackValue(value){
    if(value === null || typeof value !== 'object') return value;
    if(value.__almBackupType === 'Blob' || value.__almBackupType === 'File'){
      const blob = new Blob([base64ToArrayBuffer(value.dataBase64)], {type:value.mimeType || ''});
      if(value.__almBackupType === 'File' && typeof File !== 'undefined'){
        return new File([blob], value.fileName || 'restored-file', {type:value.mimeType || '', lastModified:value.lastModified || Date.now()});
      }
      return blob;
    }
    if(value.__almBackupType === 'ArrayBuffer') return base64ToArrayBuffer(value.dataBase64);
    if(value.__almBackupType === 'Date') return new Date(value.value);
    if(value.__almBackupType === 'TypedArray'){
      const buffer = base64ToArrayBuffer(value.dataBase64);
      const constructors = {Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array,BigInt64Array,BigUint64Array};
      const Ctor = Object.hasOwn(constructors,value.constructorName)?constructors[value.constructorName]:null;
      return Ctor ? new Ctor(buffer) : new Uint8Array(buffer);
    }
    if(Array.isArray(value)){
      const arr = [];
      for(const item of value) arr.push(await unpackValue(item));
      return arr;
    }
    const obj = {};
    for(const key of Object.keys(value)) obj[key] = await unpackValue(value[key]);
    return obj;
  }
  function requestToPromise(request){
    return new Promise(function(resolve,reject){
      request.onsuccess = function(){resolve(request.result);};
      request.onerror = function(){reject(request.error || new Error('IndexedDB request failed.'));};
    });
  }
  async function getExistingAlmDatabaseNames(){
    if(!indexedDB || typeof indexedDB.databases !== 'function'){
      throw new Error('This browser cannot list existing IndexedDB databases. Please use a recent version of Chrome or Edge to create a full backup.');
    }
    const entries = await indexedDB.databases();
    const existing = new Set(entries.map(function(entry){return entry.name;}).filter(Boolean));
    return KNOWN_DB_NAMES.filter(function(name){return existing.has(name);});
  }
  async function readDatabase(name){
    const db = await requestToPromise(indexedDB.open(name));
    try{
      const stores = [];
      for(const storeName of Array.from(db.objectStoreNames)){
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        // Queue both requests before awaiting either one; IndexedDB transactions
        // may become inactive once the event loop yields.
        const valuesRequest = store.getAll();
        const keysRequest = store.keyPath === null ? store.getAllKeys() : null;
        const valuesPromise = requestToPromise(valuesRequest);
        const keysPromise = keysRequest ? requestToPromise(keysRequest) : Promise.resolve(null);
        const values = await valuesPromise;
        const keys = await keysPromise;
        const records = [];
        for(let i=0;i<values.length;i++){
          records.push({key: keys ? await packValue(keys[i], new WeakSet()) : null, value: await packValue(values[i], new WeakSet())});
        }
        stores.push({name:storeName, keyPath:store.keyPath, autoIncrement:store.autoIncrement, records:records});
      }
      return {name:name, version:db.version, stores:stores};
    }finally{db.close();}
  }
  function allowedKey(key){
    return typeof key==='string' && key.startsWith('alm_') &&
      (!key.startsWith('alm_projects:') || key==='alm_projects:'+window.almSession?.profile?.user_id);
  }
  async function checksum(payload){
    const bytes=new TextEncoder().encode(JSON.stringify(payload));
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function verifyBackup(data){
    const audit=validateBackup(data);
    if(data.formatVersion===2){
      const {sha256,...payload}=data;
      if(!sha256 || sha256!==await checksum(payload))throw Error('Backup checksum mismatch. No changes made.');
      if(data.owner!==window.almSession?.profile?.user_id)throw Error('Backup belongs to a different account.');
    }
    return audit;
  }
  async function createBackupObject(){
    const localStorageData = {};
    for(let i=0;i<localStorage.length;i++){
      const key = localStorage.key(i);
      if(allowedKey(key)) localStorageData[key] = localStorage.getItem(key);
    }
    const databaseNames = await getExistingAlmDatabaseNames();
    const databases = [];
    for(const name of databaseNames) databases.push(await readDatabase(name));
    const payload = {
      format:'ALM_ERP_FULL_BACKUP',
      formatVersion:2,
      owner:window.almSession.profile.user_id,
      createdAt:new Date().toISOString(),
      appFile:'ALM ERP',
      localStorage:localStorageData,
      indexedDB:databases,
      note:'Contains ALM-prefixed localStorage entries and the ALM file databases found in this browser profile.'
    };
    return {...payload,sha256:await checksum(payload)};
  }
  function downloadObject(object, suffix){
    const json = JSON.stringify(object);
    const blob = new Blob([json], {type:'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g,'-');
    a.href = url;
    a.download = 'ALM_ERP_' + suffix + '_' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);}, 30000);
    return {bytes:blob.size, jsonBytes:new Blob([json]).size};
  }
  exportBtn.addEventListener('click', async function(){
    if(almIsProjectManager()) return;
    if(busy) return;
    setBusy(true); setStatus('Collecting ALM data and attachments…', false);
    try{
      const backup = await createBackupObject();
      const result = downloadObject(backup, 'Browser_Backup');
      setStatus('Backup export started. Size: ' + (result.bytes/1024/1024).toFixed(2) + ' MB. Keep this file securely and verify that it downloaded.', false);
    }catch(error){
      console.error('ALM backup failed:', error);
      setStatus('Backup failed: ' + (error.message || error), true);
      alert('ALM backup failed. No backup was confirmed.\n\n' + (error.message || error));
    }finally{setBusy(false);}
  });

  function inspectPackedValues(value, stats, path){
    if(value === null || typeof value !== 'object') return;
    if(value.__almBackupType === 'Blob' || value.__almBackupType === 'File'){
      if(typeof value.dataBase64 !== 'string' || !value.dataBase64.length) throw new Error('Missing embedded file data at ' + path + '. Restore cancelled.');
      if(!value.mimeType && value.__almBackupType === 'Blob') stats.blobsWithoutMime++;
      // Validate base64 syntax and decoded size before touching storage.
      let decoded;
      try{ decoded = atob(value.dataBase64); }catch(e){ throw new Error('Invalid base64 file payload at ' + path + '. Restore cancelled.'); }
      if(decoded.length === 0) throw new Error('Empty file payload at ' + path + '. Restore cancelled.');
      stats.files++;
      stats.fileBytes += decoded.length;
      stats.fileNames.push(value.fileName || path);
      return;
    }
    if(value.__almBackupType === 'ArrayBuffer' || value.__almBackupType === 'TypedArray'){
      if(typeof value.dataBase64 !== 'string') throw new Error('Missing binary payload at ' + path + '. Restore cancelled.');
      try{ stats.binaryBytes += atob(value.dataBase64).length; }catch(e){ throw new Error('Invalid binary payload at ' + path + '. Restore cancelled.'); }
      return;
    }
    if(Array.isArray(value)){
      value.forEach((item,index)=>inspectPackedValues(item,stats,path+'['+index+']'));
      return;
    }
    for(const key of Object.keys(value)) inspectPackedValues(value[key],stats,path+'.'+key);
  }
  function validateBackup(data){
    if(!data || data.format !== 'ALM_ERP_FULL_BACKUP' || ![1,2].includes(data.formatVersion)) throw new Error('This is not a supported ALM full-backup file.');
    if(!data.localStorage || typeof data.localStorage !== 'object' || !Array.isArray(data.indexedDB)) throw new Error('The backup file is incomplete or invalid.');
    for(const key of Object.keys(data.localStorage)) if(!allowedKey(key) || typeof data.localStorage[key]!=='string') throw new Error('The backup contains an unexpected localStorage key. Restore cancelled.');
    const names = new Set();
    const stats = {files:0,fileBytes:0,binaryBytes:0,blobsWithoutMime:0,fileNames:[]};
    let recordCount = 0;
    for(const db of data.indexedDB){
      if(!KNOWN_DB_NAMES.includes(db.name) || !Array.isArray(db.stores)) throw new Error('The backup contains an unsupported database. Restore cancelled.');
      if(names.has(db.name)) throw new Error('The backup contains duplicate database entries for ' + db.name + '. Restore cancelled.');
      names.add(db.name);
      const storeNames=new Set();
      for(const store of db.stores){
        if(storeNames.has(store.name))throw Error('Duplicate object store.');
        storeNames.add(store.name);
        if(typeof store.name !== 'string' || !Array.isArray(store.records)) throw new Error('The backup contains an invalid database store. Restore cancelled.');
        recordCount += store.records.length;
        for(let i=0;i<store.records.length;i++) inspectPackedValues(store.records[i].value,stats,db.name+'/'+store.name+'/record '+i);
      }
    }
    return {databaseCount:names.size,recordCount:recordCount,fileCount:stats.files,fileBytes:stats.fileBytes,binaryBytes:stats.binaryBytes,fileNames:stats.fileNames,localStorageCount:Object.keys(data.localStorage).length};
  }
  async function openDbForRestore(dbInfo){
    const targetVersion = Math.max(1, Number(dbInfo.version) || 1);
    const req = indexedDB.open(dbInfo.name, targetVersion);
    req.onupgradeneeded = function(event){
      const db = event.target.result;
      for(const storeInfo of dbInfo.stores){
        if(db.objectStoreNames.contains(storeInfo.name)) continue;
        const options = {};
        if(storeInfo.keyPath !== null && storeInfo.keyPath !== undefined) options.keyPath = storeInfo.keyPath;
        if(storeInfo.autoIncrement) options.autoIncrement = true;
        db.createObjectStore(storeInfo.name, options);
      }
    };
    const db = await requestToPromise(req);
    const missing = dbInfo.stores.filter(function(store){return !db.objectStoreNames.contains(store.name);});
    if(missing.length){db.close();throw new Error('Database schema mismatch for ' + dbInfo.name + '. Missing store: ' + missing.map(function(x){return x.name;}).join(', ') + '. Restore cancelled for safety.');}
    return db;
  }
  async function restoreDatabase(dbInfo){
    const db = await openDbForRestore(dbInfo);
    try{
      for(const storeInfo of dbInfo.stores){
        const store = db.transaction(storeInfo.name, 'readonly').objectStore(storeInfo.name);
        const currentKeyPath = store.keyPath;
        if(JSON.stringify(currentKeyPath) !== JSON.stringify(storeInfo.keyPath)) throw new Error('Key schema mismatch for ' + dbInfo.name + '/' + storeInfo.name + '.');
        const unpacked = [];
        for(const record of storeInfo.records){
          unpacked.push({key: record.key === null ? null : await unpackValue(record.key), value: await unpackValue(record.value)});
        }
        await new Promise(function(resolve,reject){
          const tx = db.transaction(storeInfo.name, 'readwrite');
          const target = tx.objectStore(storeInfo.name);
          // Merge by key. Records absent from a partial export are preserved.
          for(const record of unpacked){
            if(target.keyPath === null) target.put(record.value, record.key);
            else target.put(record.value);
          }
          tx.oncomplete = resolve;
          tx.onerror = function(){reject(tx.error || new Error('Could not restore ' + dbInfo.name + '/' + storeInfo.name));};
          tx.onabort = function(){reject(tx.error || new Error('Restore transaction aborted for ' + dbInfo.name + '/' + storeInfo.name));};
        });
      }
    }finally{db.close();}
  }
  async function applyRestore(data){
    await verifyBackup(data);
    // SAFETY: never delete an existing ALM IndexedDB merely because it is absent
    // from the selected backup. Older/incomplete backups may omit a database.
    // Restore only databases explicitly present in the backup; omitted databases
    // are preserved unchanged.
    for(const dbInfo of data.indexedDB) await restoreDatabase(dbInfo);
    // Apply localStorage last so the primary project state is not replaced before file DBs are restored.
    const original = new Map();
    try{
      for(const [key,value] of Object.entries(data.localStorage)){
        original.set(key,localStorage.getItem(key));
        localStorage.setItem(key,value);
      }
    }catch(error){
      for(const [key,value] of [...original].reverse()){
        if(value===null)localStorage.removeItem(key);
        else localStorage.setItem(key,value);
      }
      throw error;
    }
  }
  restoreBtn.addEventListener('click', function(){if(!busy && !almIsProjectManager()) fileInput.click();});
  fileInput.addEventListener('change', async function(){
    const file = fileInput.files && fileInput.files[0];
    if(!file || busy || almIsProjectManager()) return;
    let safetyBackup = null;
    let restoreStarted = false;
    setBusy(true); setStatus('Reading backup file…', false);
    try{
      const parsed = JSON.parse(await file.text());
      const audit = await verifyBackup(parsed);
      if(!audit.recordCount && !audit.localStorageCount)throw Error('The backup is empty.');
      const auditSummary = (parsed.formatVersion===2?'Checksum verified.':'Legacy export without checksum.')+'\n\n' +
        'localStorage keys: ' + audit.localStorageCount + '\n' +
        'File databases: ' + audit.databaseCount + '\n' +
        'Database records: ' + audit.recordCount + '\n' +
        'Embedded files: ' + audit.fileCount + '\n' +
        'Embedded file bytes: ' + (audit.fileBytes/1024/1024).toFixed(2) + ' MB\n\n' +
        'Files: ' + audit.fileNames.join(', ');
      setStatus(auditSummary, false);
      const confirmText = auditSummary + '\n\nMatching browser records will be overwritten. Other records are preserved. Cloud data is not restored. A current-state backup will be downloaded first. Continue only if this backup is the one you intend to restore.';
      if(!confirm(confirmText)){setStatus('Restore cancelled. No data was changed.', false);return;}
      setStatus('Creating a safety backup before restore…', false);
      safetyBackup = await createBackupObject();
      downloadObject(safetyBackup, 'Pre_Restore_Safety_Backup');
      setStatus('Restoring file databases and ALM records… Do not close this tab.', false);
      restoreStarted = true;
      await applyRestore(parsed);
      setStatus('Restore completed. Reloading the application…', false);
      alert('ALM backup restored. The application will now reload. If anything looks wrong, use the downloaded Pre_Restore_Safety_Backup file.');
      window.location.reload();
    }catch(error){
      console.error('ALM restore failed:', error);
      if(restoreStarted && safetyBackup){
        setStatus('Restore failed. Attempting to roll back to the pre-restore state…', true);
        try{
          await applyRestore(safetyBackup);
          setStatus('The selected restore failed, but previous values were reapplied. Verify any newly added records. Reload the application and verify your data.', true);
          alert('Restore failed. The application attempted to restore the state from immediately before the operation. Please reload and verify the data before continuing. Keep the downloaded Pre_Restore_Safety_Backup file.\n\nOriginal error: ' + (error.message || error));
        }catch(rollbackError){
          console.error('ALM restore rollback failed:', rollbackError);
          setStatus('Restore and automatic rollback both failed. Stop using this tab and recover using the downloaded Pre_Restore_Safety_Backup file.', true);
          alert('CRITICAL: Restore and automatic rollback both failed. Do not continue using this application state. Keep the downloaded Pre_Restore_Safety_Backup file and recover in a separate browser profile or test copy.\n\nRestore error: ' + (error.message || error) + '\nRollback error: ' + (rollbackError.message || rollbackError));
        }
      }else{
        setStatus('Restore did not start or could not be prepared: ' + (error.message || error), true);
        alert('ALM restore could not be completed. No restore operation was started, or the pre-restore safety backup could not be prepared.\n\n' + (error.message || error));
      }
    }finally{setBusy(false);fileInput.value='';}
  });
})();
