import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build:single` makes dist/index.html with everything inlined,
// ready to publish as a claude.ai artifact.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  test: { globals: true, environment: 'node' },
}));
