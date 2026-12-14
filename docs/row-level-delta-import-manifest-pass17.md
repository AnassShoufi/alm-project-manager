# ALM ERP Pass 17 – Row-level delta import manifest

## Scope and method
Compared the uploaded ALM full backup's MANHATTAN project records with live Supabase rows for BOQ folders, report folders, BOQ files, and report files. Used exact IDs, names, parent IDs, folder IDs, file names, file types, dates, report legacy ID, and previously verified Storage MD5 hashes. Also re-ran the offline Node test suite.

## Verified already-present records
### BOQ folders
All 5 backup folder records exist live with matching id, name, and parent_id:
- root / BOQ
- boq-folder-1788356866319-8vow8a / Civil Work
- boq-folder-1788357630046-igl7k6 / 1 (parent Civil Work)
- boq_folder_1790334681417 / Main Contract Boq (parent root)
- boq_folder_1790338380027 / Variation BOQ (parent root)

### Report folders
All 6 backup folder records exist live with matching id, name, and parent_id:
- root / Reports
- reports-folder-1788535850414-vvp3jl / Site Report (parent root)
- reports-folder-1788535880873-m3uene / Weekly Reports (parent Site Report)
- reports-folder-1788535889531-djdx59 / Monthly Reports (parent Site Report)
- reports-folder-1788535895171-jz3cv7 / Others (parent Site Report)
- reports-folder-1788535914464-iswxeg / Minutes Of Meetings (parent Site Report)

### BOQ files
All 4 backup BOQ metadata records have matching live rows by folder_id + file_name + file_type + uploaded_date. Each matching Storage object has a verified MD5 match:
- FINISHES BOQ in root (live row 952a7369…)
- FINISHES BOQ in Main Contract Boq (live row 7666896c…)
- Build Up Area.xlsx in Main Contract Boq (live row fef7f556…)
- BEME bored pile PDF in root (live row 660ba581…)

The two FINISHES BOQ entries are intentionally separate records in separate folders. Do not deduplicate them even though their binary content is identical.

### Report file
The report row exists live and matches the backup by legacy_id `report-1788535943535-9wyfa8`, title, filename, folder_id, file type and previously verified Storage MD5. The title is `INVOICE 001- PERIWINKLE LEKKI.pdf` while filename is `Revised Swimming Pool Details (07-09-2026).pdf`. This difference exists in both source backup and live row; preserve it exactly and do not silently correct.

## Delta decision
- **Skip insert:** all 5 BOQ folders, 6 report folders, 4 BOQ files, and 1 report file. These are already present.
- **Blocked:** 2 Documents due to absent IndexedDB binaries and one title/filename conflict.
- **Blocked/clarify:** 1 Drawing record has blank fileData and a filename whose bytes match the Report PDF, not independently verified drawing content.
- **Metadata-only decision needed:** 2 Drawing records have no filename or fileData. Confirm whether they should be created as metadata-only records.
- **Candidate after validation:** 3 Weekly Reports, 6 Payments, 3 Variations with 7 payment stages, 3 Subcontractors with 3 work items and 3 progress stages, 11 Manpower records, 12 Equipment records, and 4 project To-Dos. Each still needs payload validation against live constraints.
- **Blocked:** project `gjfgh` has no confirmed live UUID.

## Offline tests
Executed `node --test` in `/mnt/data/alm-mock-adapter`: 13 passed, 0 failed.

## Files
A CSV delta manifest is generated at `ALM_ERP_Pass17_Delta_Import_Manifest.csv` with 29 decisions/rows.

## Safety
Live database inspection was SELECT-only. No writes, Storage uploads, schema changes, migrations, RLS changes, or application HTML edits.
