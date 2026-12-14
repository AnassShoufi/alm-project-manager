# Pass 11 correction – weekly report null check

A re-open of the raw uploaded backup shows all three MANHATTAN weekly reports have non-null `hse`, `reviewApproval`, and `progressPhotos` values. Week 2 is not null for those fields. The earlier Pass 11 statement claiming null values in week 2 was an inspection error and must not be used for migration decisions.

The Pass 12 builder preserves the actual source JSON and independently records source-null fields if any occur in future backup versions.
