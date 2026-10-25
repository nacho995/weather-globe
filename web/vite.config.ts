// defineConfig de vitest/config: es el de Vite ampliado con la sección "test".
import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    // Por defecto Vite incrusta como data: base64 los ficheros de menos de 4 KB, y algunos
    // subconjuntos de las fuentes lo son. La CSP de nginx (font-src 'self') bloquea las fuentes
    // data:, así que todo se sirve como fichero propio en vez de relajar la CSP.
    assetsInlineLimit: 0,
  },
  server: {
    // En desarrollo, /api/* se reenvía al backend Spring. Para el navegador todo es el mismo
    // origen (localhost:5173), así que no hace falta configurar CORS en Java.
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  test: {
    // Solo los tests unitarios. Sin esto Vitest también recoge tests/e2e/*.spec.ts, que son de
    // Playwright, y falla al importarlos.
    include: ['src/**/*.test.ts'],
  },
});
