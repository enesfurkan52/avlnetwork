UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.6',
    "latestVersion" = '1.0.6',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.6.exe',
    "message" = 'AVLxPilot 1.0.6 adds automatic startup update checks, download progress, safe deferred installation, and automatic restart after updating.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
