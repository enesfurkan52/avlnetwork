UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.11',
    "latestVersion" = '1.0.11',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.11.exe',
    "message" = 'AVLxPilot 1.0.11 normalizes simulator aircraft ICAO values before network connect.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
