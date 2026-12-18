import test from 'node:test';
import assert from 'node:assert/strict';
import { syncProgressPicturesLink } from './supabase-progress-pictures-bridge.mjs';
function repoMock(rows=[]) {
  const calls=[];
  return { calls, repo:{
    listProject:async (...a)=>{calls.push(['list',...a]);return rows;},
    insertProject:async (...a)=>{calls.push(['insert',...a]);return {id:'new-link',...a[2]};},
    updateProject:async (...a)=>{calls.push(['update',...a]);return {id:a[2],...a[3]};},
    deleteProject:async (...a)=>{calls.push(['delete',...a]);return {id:a[2]};}
  }};
}
test('progress pictures link inserts when no cloud record exists',async()=>{
 const m=repoMock();const saved=await syncProgressPicturesLink(m.repo,'project-1','https://drive.google.com/drive/folders/abc');
 assert.equal(saved.drive_url,'https://drive.google.com/drive/folders/abc');
 assert.equal(m.calls[1][0],'insert');
});
test('progress pictures link updates existing cloud record',async()=>{
 const m=repoMock([{id:'link-1',drive_url:'https://drive.google.com/old'}]);
 await syncProgressPicturesLink(m.repo,'project-1','https://drive.google.com/new');
 assert.deepEqual(m.calls[1],['update','project_progress_picture_links','project-1','link-1',{drive_url:'https://drive.google.com/new'}]);
});
test('removing progress pictures link deletes cloud metadata rows',async()=>{
 const m=repoMock([{id:'link-1'},{id:'link-2'}]);
 await syncProgressPicturesLink(m.repo,'project-1','');
 assert.equal(m.calls.filter(x=>x[0]==='delete').length,2);
});
