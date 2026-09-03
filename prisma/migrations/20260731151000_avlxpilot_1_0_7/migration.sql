UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.7',
    "latestVersion" = '1.0.7',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.7.exe',
    "message" = 'AVLxPilot 1.0.7 fixes numeric Pilot ID sign-in and adds a fixed AVL prefix with local field validation.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
