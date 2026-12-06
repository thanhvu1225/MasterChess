import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    base: env.GITHUB_PAGES === 'true' ? '/MasterChess/' : '/',
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: {
        '/chess-api': {
          target: 'https://api.chess.com/pub',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/chess-api/, ''),
          headers: {
            'User-Agent': 'MasterChessAnalyzer/1.0 (https://github.com/thanhvu1225/MasterChess)',
          },
        },
        '/lichess-api': {
          target: 'https://lichess.org/api',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/lichess-api/, ''),
        },
      },
    },
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-chess': ['chess.js'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
  };
});
