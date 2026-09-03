UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.9',
    "latestVersion" = '1.0.9',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.9.exe',
    "message" = 'AVLxPilot 1.0.9 fixes X-Plane 12 plugin startup and installed component button state.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
