import { defineConfig } from 'vitest/config'

// 獨立設定：測試只跑純邏輯，不需要載入 Electron 外掛
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node', setupFiles: ['src/text/test-setup.ts'] },
})
