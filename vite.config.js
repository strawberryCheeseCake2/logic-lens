import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { sketchApi } from './server/sketch-api.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const clientEnv = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig(({ command, mode, isPreview }) => {
  const plugins = [];
  if (command === 'serve' || isPreview) {
    const env = loadEnv(mode, root, ['OPENAI_API_KEY', 'OPENAI_MODEL']);
    plugins.push(sketchApi({ key: env.OPENAI_API_KEY?.trim(), model: env.OPENAI_MODEL?.trim() }));
  }
  return {
    envDir: clientEnv,
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/ai-logs/**'] } },
    esbuild: { jsx: 'automatic' },
    plugins,
  };
});
