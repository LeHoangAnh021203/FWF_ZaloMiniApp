import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import zaloMiniApp from 'zmp-vite-plugin';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  return {
    base: '',
    plugins: [react(), zaloMiniApp()],
    define: {
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.VITE_SUPABASE_ANON_KEY ?? '')
    },
    build: {
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[name].[hash].module.js',
          chunkFileNames: 'assets/[name].[hash].module.js',
          assetFileNames: 'assets/[name].[hash].[ext]'
        }
      }
    },
    resolve: {
      alias: {
        components: fileURLToPath(new URL('./src/components', import.meta.url)),
        hooks: fileURLToPath(new URL('./src/hooks', import.meta.url)),
        pages: fileURLToPath(new URL('./src/pages', import.meta.url)),
        services: fileURLToPath(new URL('./src/services', import.meta.url)),
        types: fileURLToPath(new URL('./src/types', import.meta.url))
      }
    },
    server: {
      host: true,
      port: 5173
    }
  };
});
