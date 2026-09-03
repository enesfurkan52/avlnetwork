UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.8',
    "latestVersion" = '1.0.8',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.8.exe',
    "message" = 'AVLxPilot 1.0.8 fixes X-Plane 12 plugin startup and verifies installed Plugin and X-CSL payloads.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
