import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  main: {
    build: {
      outDir: 'out/main',
      // Bundle @modelcontextprotocol/sdk into mcp.mjs so it runs standalone under ELECTRON_RUN_AS_NODE=1 inside app.asar.unpacked.
      externalizeDeps: {
        exclude: ['@modelcontextprotocol/sdk'],
      },
      rollupOptions: {
        input: {
          index: resolve('electron/main/index.ts'),
          mcp: resolve('electron/mcp/index.ts'),
        },
        output: {
          entryFileNames: (chunk) => (chunk.name === 'mcp' ? 'mcp.mjs' : '[name].js'),
        },
      },
    },
  },
  preload: {
    build: {
      outDir: 'out/preload',
      rollupOptions: {
        input: { index: resolve('electron/preload/index.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: '.',
    plugins: [react(), tailwindcss()],
    build: {
      outDir: 'out/renderer',
      rollupOptions: {
        input: resolve('index.html'),
      },
    },
  },
});
