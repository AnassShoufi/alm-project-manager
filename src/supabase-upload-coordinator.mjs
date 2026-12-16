// Metadata-first upload orchestration for the ALM private bucket.
// The caller supplies a metadata writer because each module has a different schema.
// No automatic metadata deletion: Storage and Postgres are not one transaction.
export function createMetadataFirstUpload({createMetadata,uploadFile,onUploadFailure}={}){
  if(typeof createMetadata!=='function') throw new Error('createMetadata callback is required.');
  if(typeof uploadFile!=='function') throw new Error('uploadFile callback is required.');
  return async function execute(input){
    if(!input||typeof input!=='object'||!input.metadata||typeof input.metadata!=='object')
      throw new Error('A metadata record is required.');
    if(typeof input.storagePath!=='string'||!input.storagePath.trim())
      throw new Error('A deterministic storage path is required.');
    const metadata=await createMetadata({...input.metadata,storage_path:input.storagePath});
    if(!metadata||typeof metadata!=='object'||!metadata.id)
      throw new Error('Metadata creation returned no record identity; upload was not attempted.');
    try{
      const uploaded=await uploadFile({storagePath:input.storagePath,metadata,file:input.file});
      return {metadata,uploaded,status:'uploaded'};
    }catch(error){
      if(typeof onUploadFailure==='function'){
        try{await onUploadFailure({error,metadata,storagePath:input.storagePath});}
        catch(reconciliationError){
          error.reconciliationError=reconciliationError;
        }
      }
      error.metadataRecord=metadata;
      error.storagePath=input.storagePath;
      throw error;
    }
  };
}
