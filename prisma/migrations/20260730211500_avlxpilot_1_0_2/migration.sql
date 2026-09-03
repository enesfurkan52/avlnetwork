UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.2',
    "latestVersion" = '1.0.2',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.2.exe',
    "message" = 'AVLxPilot 1.0.2 fixes an X-CSL integrity scan stack overflow.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
