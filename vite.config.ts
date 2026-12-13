import { defineConfig } from 'vite';

// base './' keeps asset paths relative so the build works on GitHub Pages and inside the Android app.
export default defineConfig({
  base: './',
});
