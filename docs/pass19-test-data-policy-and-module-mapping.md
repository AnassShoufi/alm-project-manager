# ALM ERP Pass 19 – Test-data scope and module mapping

## User-confirmed scope
MANHATTAN attachments/reports are test artifacts; exact file restoration is not required. Preserve application structure, data model, relationships and Storage workflow. Do not delete existing live records or infer that all business records are disposable.

## Implemented offline mappings
- Subcontractor → work item → progress stage, preserving legacy parent references.
- Weekly reports with their structured sections.
- Progress photos and subcontractor invoice Data URLs separated into upload candidates; no upload performed.
- Project To-Dos with blank completion timestamps converted to null.
- Required numeric fields remain blockers when missing; no silent zero defaults.

## Real-backup test result
Ran `node --test` in the offline adapter directory: **23 passed, 0 failed** (existing suite plus five Pass 19 module tests).

## Important limitations
- This is a source-to-intermediate payload mapping, not yet a final insert-ready Supabase adapter. UUID resolution for child records and final column-name validation remain necessary.
- Weekly report JSONB field shapes need a final comparison against the complete source and live schema before import.
- Test attachment candidates remain `upload:false`; user approval and a separate Storage path plan are required before any upload.
- Blank/ambiguous financial fields remain blocked by strict financial audit.
- Equipment duplicate legacy IDs are preserved; no merge performed.
- Blank manpower placeholders are preserved and require a mapping decision before insert.

## Safety
No Supabase writes, Storage uploads/deletes, DDL, RLS changes, deployments, or app HTML edits. Work remains on `supabase-integration`.
