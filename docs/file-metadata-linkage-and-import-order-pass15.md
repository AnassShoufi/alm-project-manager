# ALM ERP Pass 15 – File metadata linkage and import ordering

## Scope
Read-only comparison of the uploaded backup, extracted embedded assets, and live private Storage inventory. Live schema columns were read from `information_schema.columns`. No mutation performed.

## Exact binary reconciliation
The four unique embedded non-image binaries have exact MD5 matches in the live bucket. One binary (the 51,999-byte XLSX) exists at two distinct Storage paths, so there are five matching object paths for four unique binaries:
- 51,999-byte XLSX → `MANHATTAN/BOQ/boq_folder_1790334681417/02_FINISHES BOQ for MANHATAN DEVELOPMENT.xlsx` AND `MANHATTAN/BOQ/root/01_FINISHES BOQ for MANHATAN DEVELOPMENT.xlsx`.
- 13,256-byte XLSX → `MANHATTAN/BOQ/root/03_Build Up Area.xlsx`.
- 37,886-byte PDF → `MANHATTAN/BOQ/root/04_BEME - Bored Pile - (1No to 38m Depth & 2No to 35m Depth; Dia. 1000mm) (1).pdf`.
- 706,458-byte PDF → `MANHATTAN/Reports/reports-folder-1788535880873-m3uene/01_Revised Swimming Pool Details (07-09-2026).pdf`.

Three unique JPEG progress photos (113,180; 269,664; 191,128 bytes) have no exact match in the 9-object live Storage inventory. They remain local upload candidates only.

## Source metadata anomalies
1. BOQ[0] and BOQ[1] have the same filename and identical binary content but different folder IDs (`root` and `boq_folder_1790334681417`). They are two distinct metadata placements, while the binary is duplicated in Storage at two paths. Preserve both records and both path associations; do not deduplicate the metadata rows.
2. Document record `document_1790325382749-m78t93` has title `ALMOSOH PILE AXIAL COMPRESSIVE LOAD TEST - TP002.pdf` but fileName `INVOICE 001- PERIWINKLE LEKKI.pdf`. Its IndexedDB binary is absent from the backup. Neither field can be assumed correct without source verification.
3. Report record `report-1788535943535-9wyfa8` has title `INVOICE 001- PERIWINKLE LEKKI.pdf` but fileName `Revised Swimming Pool Details (07-09-2026).pdf`. Its embedded bytes match the existing 706,458-byte report PDF in Storage by MD5. Preserve both title and filename exactly; do not silently harmonize them.
4. Payment records 1 and 2 contain invoiceFileData bytes identical to the same 706,458-byte report PDF. The same PDF is also present as the Report record binary. This is shared content, not evidence of three separate physical files. Use one object path and maintain separate metadata references only after confirming intended ownership.
5. Drawing 001 has fileName and fileId but blank fileData; the exact binary cannot be confirmed from the backup. Other two drawing records have blank file metadata.
6. Document metadata references two file IDs but no IndexedDB binary records are present in the backup. The file IDs are not proof that the corresponding binaries exist in Storage.

## Live schema alignment
- `documents.id` is text; `drawings.id` is text.
- `boq_files.id`, `report_files.id`, `payments.id`, `weekly_reports.id`, and child table IDs are UUID.
- `drawings` includes legacy_file_data and storage_path; `documents` has legacy_file_id and storage_path; BOQ/report metadata have storage_path.
- Weekly report photos are JSONB; their embedded image bytes require separate Storage objects and JSON references.
- Existing Storage paths are legacy project/module paths. Do not rename them during initial migration.

## Recommended insert dependency order
1. Resolve and validate project UUIDs (four matched; `gjfgh` remains excluded/blocked).
2. Insert module folders: document, drawing, BOQ, report (parents before children).
3. Insert subcontractors, then work items, then progress stages.
4. Insert variations, then payment stages.
5. Insert standalone project records: documents, drawings, BOQ files, report files, weekly reports, payments, project To-Dos.
6. Insert file metadata only after exact storage_path mapping is established; upload only the 3 missing JPEGs after explicit approval and final path plan.
7. Verify row counts, foreign keys, file hash/path mapping, and application readback before enabling cloud persistence.

## Hard blockers before import
- Unmatched project `gjfgh`.
- Blank variation financial fields previously identified (one WHT and one Approved Value).
- Missing binary data for document IndexedDB files and drawing file data.
- Conflicting document/report title vs filename fields.
- Shared PDF references across report and payment records need explicit object-reference strategy.
- No live app/Auth integration exists yet; do not treat metadata insertability as end-to-end app readiness.

## Safety
SELECT-only live database inspection. No inserts, updates, deletes, uploads, renames, migrations, policy edits, or HTML changes.
