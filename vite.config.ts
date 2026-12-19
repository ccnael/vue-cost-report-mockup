import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'
import vuetify from 'vite-plugin-vuetify'

// Build into ./dist. Only this dedicated folder is emptied on each build.
const outDir = fileURLToPath(new URL('./dist', import.meta.url))

// @mdi/font ships eot/woff/ttf fallbacks for browsers NetSuite doesn't
// support; only woff2 is ever fetched. Drop the rest (~3 MB) from the build.
const mdiWoff2Only = (): Plugin => ({
  name: 'mdi-woff2-only',
  generateBundle(_, bundle) {
    for (const [fileName, asset] of Object.entries(bundle)) {
      if (/materialdesignicons-webfont\.(eot|woff|ttf)$/.test(fileName)) {
        delete bundle[fileName]
      } else if (asset.type === 'asset' && fileName.endsWith('.css')) {
        asset.source = String(asset.source)
          .replace(/src:url\([^)]*webfont\.eot[^)]*\);/, '')
          .replace(/url\([^)]*webfont\.eot[^)]*\)format\("embedded-opentype"\),/, '')
          .replace(/,url\([^)]*webfont\.woff\?[^)]*\)format\("woff"\)/, '')
          .replace(/,url\([^)]*webfont\.ttf[^)]*\)format\("truetype"\)/, '')
      }
    }
  },
})

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true }), mdiWoff2Only()],
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Fixed names (no content hash) so a server-side page can reference them.
        entryFileNames: 'app.js',
        chunkFileNames: '[name].js',
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.css')) ? 'app.css' : '[name][extname]',
      },
    },
  },
})
