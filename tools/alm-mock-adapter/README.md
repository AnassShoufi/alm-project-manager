# ALM ERP offline mock adapter

Run locally: `node --test tools/alm-mock-adapter/adapter.test.mjs`.

**Fixture limitation:** tests use synthetic data embedded in the test file. The Library contains ALM HTML app copies with backup export code, but no actual exported `ALM_ERP_FULL_BACKUP.json` was found. Passing tests therefore validate only synthetic examples, not live ALM records.

The transformer requires explicit legacy project ID → verified UUID mappings. Missing mappings are reported, never guessed. IndexedDB files are inventoried only. Weekly-report payload serialization is intentionally left unresolved.

No network, Supabase client, SQL, DDL/DML, Storage upload, migration, production data write, or `index.html` modification occurs.
