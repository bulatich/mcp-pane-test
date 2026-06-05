import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  timeout: 30_000,
  use: {
    // Используем chrome, который у нас уже есть от puppeteer.
    launchOptions: {
      executablePath:
        '/home/claude/.cache/puppeteer/chrome/linux-131.0.6778.204/chrome-linux64/chrome',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    },
  },
  // Запрещаем параллелизм для теста — один MCP-server инстанс на тест.
  workers: 1,
  reporter: 'list',
});
