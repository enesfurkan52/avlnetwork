-- Keep existing pilot numbers immutable while making AVL1000 the first ID in
-- a newly provisioned database. On populated databases, the next ID remains
-- one greater than the current maximum.
SELECT setval(
  pg_get_serial_sequence('"PilotProfile"', 'pilotNumber'),
  GREATEST(
    COALESCE((SELECT MAX("pilotNumber") FROM "PilotProfile"), 999) + 1,
    1000
  ),
  false
);
