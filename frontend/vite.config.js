import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Development backend target (deployed Render URL commented out for local development)
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:5000';
  // const proxyTarget = env.VITE_PROXY_TARGET || 'https://rprg.onrender.com';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: proxyTarget.startsWith('https'),
          ws: true,
          cookieDomainRewrite: 'localhost',
        },
      },
    },
  };
});
