UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.12',
    "latestVersion" = '1.0.12',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.12.exe',
    "message" = 'AVLxPilot 1.0.12 installs client updates automatically and safely synchronizes installed X-Plane Plugin copies.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
