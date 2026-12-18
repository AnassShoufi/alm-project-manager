// Supabase bridge for project Progress Pictures Google Drive links.
const wrapped = new WeakSet();
function projectFor(id) {
  return (window.projects || []).find(p => String(p.id) === String(id));
}
function context(project) {
  if (!project?._supabaseId || !window.almRuntime || !window.almSession?.profile?.is_active)
    throw new Error('An authenticated project with a confirmed Supabase ID is required.');
  return { repo: window.almRuntime.getRepository(), projectId: project._supabaseId };
}
export async function syncProgressPicturesLink(repo, projectId, driveUrl) {
  if (!repo || !projectId) throw new Error('Repository and project UUID are required.');
  const rows = await repo.listProject('project_progress_picture_links', projectId);
  const existing = rows[0];
  if (!driveUrl) {
    for (const row of rows) await repo.deleteProject('project_progress_picture_links', projectId, row.id);
    return null;
  }
  if (existing) {
    const saved = await repo.updateProject('project_progress_picture_links', projectId, existing.id, { drive_url: driveUrl });
    return saved;
  }
  return repo.insertProject('project_progress_picture_links', projectId, { drive_url: driveUrl });
}
function notify(error) {
  console.error('[ALM Progress Pictures cloud sync]', error);
  window.dispatchEvent(new CustomEvent('alm:sync-error', { detail: { message: 'Progress Pictures link was not saved to Supabase: ' + (error?.message || String(error)) } }));
}
function wrap(name, remove) {
  const original = window[name];
  if (typeof original !== 'function' || wrapped.has(original)) return;
  const replacement = async function(projectId, ...args) {
    const project = projectFor(projectId);
    const result = await original.call(this, projectId, ...args);
    if (!project) return result;
    try {
      const { repo, projectId: cloudId } = context(project);
      await syncProgressPicturesLink(repo, cloudId, String(project.progressPicturesDriveUrl || '').trim());
      window.dispatchEvent(new CustomEvent('alm:sync-success', { detail: { projectId: String(projectId), source: 'progress-pictures' } }));
    } catch (error) { notify(error); }
    return result;
  };
  wrapped.add(replacement);
  window[name] = replacement;
}
async function hydrate() {
  for (const project of window.projects || []) {
    if (!project?._supabaseId) continue;
    const { repo, projectId } = context(project);
    const rows = await repo.listProject('project_progress_picture_links', projectId);
    project.progressPicturesDriveUrl = rows[0]?.drive_url || '';
  }
  (window.saveBrowserCache||window.persist)?.();
}
function install() {
  if (!window.almSession || !window.almRuntime) return;
  wrap('saveProgressPicturesLink', false);
  wrap('removeProgressPicturesLink', true);
  hydrate().catch(notify);
}
if (typeof window !== 'undefined') {
  window.addEventListener('alm:authenticated', install);
  window.addEventListener('alm:projects-loaded', install);
  if (window.almSession) install();
}
