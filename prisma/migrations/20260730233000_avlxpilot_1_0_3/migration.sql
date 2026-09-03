UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.3',
    "latestVersion" = '1.0.3',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.3.exe',
    "message" = 'AVLxPilot 1.0.3 adds the redesigned interface and user-initiated Plugin and X-CSL installation.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
