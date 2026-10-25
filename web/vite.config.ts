import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // En desarrollo, /api/* se reenvía al backend Spring. Para el navegador todo es el mismo
    // origen (localhost:5173), así que no hace falta configurar CORS en Java.
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
});
