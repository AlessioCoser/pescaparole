// Prove dell'interfaccia in un browser vero (Chromium). Si lanciano con: npm run test:ui
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'test-ui',
  timeout: 120000,
  fullyParallel: true,
  workers: '100%', // le prove sono calcolo puro: si usano tutti i processori
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8787',
    serviceWorkers: 'block', // la cache offline non deve mescolarsi con i file sotto prova
    trace: 'off',
  },
  webServer: {
    command: 'node test-ui/server.js 8787',
    url: 'http://127.0.0.1:8787/index.html',
    reuseExistingServer: true,
  },
});
