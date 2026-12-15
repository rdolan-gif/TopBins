import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` -> GitHub Pages build under /TopBins/
// `npm run build:single` -> one self-contained index.html (for previews)
export default defineConfig(({ command, mode }) => {
  const single = mode === 'single';
  return {
    base: command === 'serve' || single ? './' : '/TopBins/',
    plugins: [react(), ...(single ? [viteSingleFile()] : [])],
    build: {
      outDir: single ? 'dist-single' : 'dist',
      chunkSizeWarningLimit: 2000,
    },
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node',
    },
  };
});
