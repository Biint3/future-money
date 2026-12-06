import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { execSync } from 'node:child_process';

// the footer's version: build date and short commit (empty outside a git checkout)
const commit = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return ''; } })();
const BUILD = { date: new Date().toISOString().slice(0, 10), commit };

// `npm run build:single` makes dist/index.html with everything inlined,
// ready to publish as a claude.ai artifact.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  test: { globals: true, environment: 'node' },
}));
