import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [cloudflare()],
  environments: {
    // the pages players open; the server (server/index.js) is built by the Cloudflare plugin
    client: {
      build: {
        chunkSizeWarningLimit: 1200,
        rollupOptions: {
          input: {
            main: here('./index.html'),
            host: here('./host/index.html'), // /host: start a block over (src/host.js)
            style01: here('./boards/style-01/index.html'),
            style02: here('./boards/style-02/index.html'),
          },
        },
      },
    },
  },
});
