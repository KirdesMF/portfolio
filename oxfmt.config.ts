import { tanstackConfig } from '@tanstack/oxfmt-config'
import { defineConfig } from 'oxfmt'

export default defineConfig({
  ...tanstackConfig,
  ignorePatterns: [
    ...tanstackConfig.ignorePatterns,
    'src/paraglide/**',
    'src/routeTree.gen.ts',
    '.wrangler/**',
    'dist/**',
  ],
})
