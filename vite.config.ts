import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // these load with the 3D world, after first paint; naming them avoids a reload on the first dev run
  optimizeDeps: { include: ['three', 'three/examples/jsm/geometries/RoundedBoxGeometry.js', '@react-three/fiber', '@react-three/postprocessing', 'postprocessing'] },
  build: { chunkSizeWarningLimit: 1600 },
});
