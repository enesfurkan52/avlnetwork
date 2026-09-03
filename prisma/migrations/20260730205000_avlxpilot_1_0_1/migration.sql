UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.1',
    "latestVersion" = '1.0.1',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.1.exe',
    "message" = 'AVLxPilot 1.0.1 fixes the required VeloPack runtime deployment.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
