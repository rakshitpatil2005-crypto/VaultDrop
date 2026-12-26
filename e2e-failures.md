## ❌ E2E failed but no failed tests were found in the report

Total tests parsed: 16. The report may be incomplete.

```
{
  "config": {
    "configFile": "/home/runner/work/VaultDrop/VaultDrop/playwright.config.ts",
    "rootDir": "/home/runner/work/VaultDrop/VaultDrop/tests/e2e",
    "forbidOnly": true,
    "fullyParallel": true,
    "globalSetup": null,
    "globalTeardown": null,
    "globalTimeout": 0,
    "grep": {},
    "grepInvert": null,
    "maxFailures": 0,
    "metadata": {
      "actualWorkers": 1
    },
    "preserveOutput": "always",
    "reporter": [
      [
        "html"
      ],
      [
        "json"
      ]
    ],
    "reportSlowTests": {
      "max": 5,
      "threshold": 15000
    },
    "quiet": false,
    "projects": [
      {
        "outputDir": "/home/runner/work/VaultDrop/VaultDrop/test-results",
        "repeatEach": 1,
        "retries": 1,
        "metadata": {},
        "id": "desktop",
        "name": "desktop",
        "testDir": "/home/runner/work/VaultDrop/VaultDrop/tests/e2e",
        "testIgnore": [],
        "testMatch": [
          "**/*.@(spec|test).?(c|m)[jt]s?(x)"
        ],
        "timeout": 45000
      },
      {
        "outputDir": "/home/runner/work/VaultDrop/VaultDrop/test-results",
        "repeatEach": 1,
        "retries": 1,
        "metadata": {},
        "id": "mobile",
        "name": "mobile",
        "testDir": "/home/runner/work/VaultDrop/VaultDrop/tests/e2e",
        "testIgnore": [],
        "testMatch": [
          "**/*.@(spec|test).?(c|m)[jt]s?(x)"
        ],
        "timeout": 45000
      }
    ],
    "shard": null,
    "updateSnapshots": "missing",
    "version": "1.48.2",
    "workers": 1,
    "webServer": {
      "command": "npm run build && node dist-api/index.cjs",
      "url": "http://localhost:3000",
      "reuseExistingServer": false,
      "timeout": 180000,
      "stdout": "pipe",
      "stderr": "pipe",
      "env": {
        "NODE_ENV": "test",
        "VAULTDROP_ENV": "mock",
        "PORT": "3000",
        "VAULTDROP_BASE_URL": "http://localhost:3000",
        "SESSION_SECRET": "e2e-test-session-secret-no
```