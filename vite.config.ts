import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // Moteur et services : environnement Node ; tests d'interface : happy-dom (déclaré en tête de fichier).
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
