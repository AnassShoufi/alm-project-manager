// Only a confirmed failed conditional write can discard this attempt's unique upload.
// A lost response could mean that the new path is already the live attachment.
export async function commitUpload(storage, target, path, commit) {
  try {
    return await commit();
  } catch (error) {
    if (error?.code === 'ALM_WRITE_CONFLICT' && path) {
      try {
        await storage.removeProjectFile({...target,storagePath:path});
      } catch (cleanupError) {
        console.warn('Unlinked upload could not be removed',cleanupError);
        throw new Error(error.message+' The unused upload also needs cleanup.',{cause:error});
      }
    }
    throw error;
  }
}
