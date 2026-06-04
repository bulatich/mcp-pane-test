import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    matchers: 'src/matchers.ts',
  },
  format: ['esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  // Bundle @mcp-pane/shared into the output so users don't need it as a separate dep.
  // External deps stay external — they'll be installed by the user's package manager.
  noExternal: ['@mcp-pane/shared'],
  // Make sure these stay external:
  external: ['@modelcontextprotocol/sdk', 'vitest'],
});
