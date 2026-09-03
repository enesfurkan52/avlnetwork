UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.4',
    "latestVersion" = '1.0.4',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.4.exe',
    "message" = 'AVLxPilot 1.0.4 adds the refined English interface, rounded interactive surfaces, dark translucent Windows chrome, and the corrected desktop shortcut name.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
