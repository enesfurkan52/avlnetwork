UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.10',
    "latestVersion" = '1.0.10',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.10.exe',
    "message" = 'AVLxPilot 1.0.10 fixes X-Plane 11 and 12 Plugin runtime version detection.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
