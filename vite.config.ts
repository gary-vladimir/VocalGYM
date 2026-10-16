import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  // The audio code also runs inside the AudioWorklet, where hot-reload helpers (which need `window`) would break it.
  plugins: [preact({ exclude: [/node_modules/, /src\/audio\//] })],
  server: { watch: { usePolling: true, interval: 300 } },
});
