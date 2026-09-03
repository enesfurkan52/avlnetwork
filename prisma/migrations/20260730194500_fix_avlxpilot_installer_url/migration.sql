UPDATE "ClientPolicy"
SET "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.0.exe',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
