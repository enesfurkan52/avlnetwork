UPDATE "ClientPolicy"
SET "minimumVersion" = '1.0.5',
    "latestVersion" = '1.0.5',
    "downloadUrl" = 'https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.5.exe',
    "message" = 'AVLxPilot 1.0.5 fixes realtime connection feedback, removes hover flicker, corrects the Windows taskbar icon, and adds automatic or manual X-Plane and X-CSL paths with cancellation and safe uninstall controls.',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'avlxpilot-test';
