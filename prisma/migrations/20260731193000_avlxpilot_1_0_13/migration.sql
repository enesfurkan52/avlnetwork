UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.13',
    "latestVersion" = '1.0.13',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.13.exe',
    "message" = 'AVLxPilot 1.0.13 adds X-CSL-backed pilot-confirmed network identity and automatic client/plugin updates.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
