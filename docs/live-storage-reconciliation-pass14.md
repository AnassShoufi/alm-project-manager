# ALM ERP Pass 14 – Storage reconciliation (read-only)

Supabase project: `wzgwpzzdurccghdudedi`
Bucket: `alm-files` (private)
Source backup: `ALM_ERP_Full_Backup_2026-12-14T20-24-37-959Z.json`

## Live Storage inventory

The live bucket query returned exactly 9 objects:
- 1 ZIP upload package (744,452 bytes).
- 4 non-empty project files under MANHATTAN/BOQ and MANHATTAN/Reports.
- 4 zero-byte `.emptyFolderPlaceholder` objects.

The bucket is private.

## Exact embedded-file matches

MD5 checksums computed from the 7 unique files extracted from the user's backup were compared with the Storage object's ETag values. Four exact matches were confirmed:

| Backup asset | Size | Storage object path | Match |
|---|---:|---|---|
| BOQ XLSX (51,999 bytes) | 51,999 | `MANHATTAN/BOQ/boq_folder_1790334681417/02_FINISHES BOQ for MANHATAN DEVELOPMENT.xlsx` | Exact MD5 |
| BOQ XLSX (13,256 bytes) | 13,256 | `MANHATTAN/BOQ/root/03_Build Up Area.xlsx` | Exact MD5 |
| BOQ PDF (37,886 bytes) | 37,886 | `MANHATTAN/BOQ/root/04_BEME - Bored Pile - (1No to 38m Depth & 2No to 35m Depth; Dia. 1000mm) (1).pdf` | Exact MD5 |
| Report PDF (706,458 bytes) | 706,458 | `MANHATTAN/Reports/reports-folder-1788535880873-m3uene/01_Revised Swimming Pool Details (07-09-2026).pdf` | Exact MD5 |

These four files are present both as embedded Data URLs in the backup and as objects in the live bucket.

## Backup assets not found in live bucket

Three unique JPEG progress photos (573,972 bytes total) have no matching object among the 9 live Storage records based on exact MD5/size comparison. Their Data URLs are present in the backup and were extracted locally. Do not upload duplicates until the weekly-report metadata and intended storage path convention are confirmed.

## Metadata linkage findings

- The live inventory query found no separate file metadata table rows by itself; object records exist in Storage.
- Existing paths are legacy paths, not a uniform UUID-based scheme.
- Empty folder placeholder objects should not be treated as user files or imported as document records.
- The ZIP package is a backup/upload package, not a project document record.
- The backup contains two document metadata records, three drawing metadata records, four BOQ entries, and one report record. Some records reference file IDs or Data URLs; exact metadata-to-object mapping must be based on content hash and source fields, not filename assumptions.
- The four matched objects are exact binary matches, but the current SQL query does not prove that the app's metadata rows reference those exact paths.

## Safe migration requirements

1. Preserve existing object paths; do not rename/move legacy objects during initial migration.
2. Build an explicit source-record → object-path map using exact hash, size, MIME type and module ownership.
3. Do not create metadata rows until folder IDs and file record IDs are resolved.
4. Treat the 3 missing JPEGs as upload candidates only after authorization and final path mapping.
5. Do not delete placeholders or ZIP package as part of this review.
6. Continue to use private bucket access and authenticated download paths.

## Safety
Only SELECT queries against `storage.buckets` and `storage.objects` were executed. No Storage upload, update, delete, SQL data mutation, migration, policy change, or app edit occurred.
