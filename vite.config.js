import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        assetFileNames(asset) {
          // Tesseract resolves the model by language name inside langPath.
          return asset.names.includes('eng.traineddata.gz')
            ? 'assets/eng.traineddata.gz'
            : 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
});
