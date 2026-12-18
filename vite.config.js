import fs from 'fs'
import { execSync } from 'child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

function getGitShortHash() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return 'local'
  }
}

function getTaipeiBuildTime() {
  const taipeiMs = Date.now() + 8 * 60 * 60 * 1000
  return new Date(taipeiMs).toISOString().slice(0, 16).replace('T', ' ')
}

const BUILD_HASH = getGitShortHash()
const BUILD_TIME = getTaipeiBuildTime()
const VERSION_PAYLOAD = JSON.stringify(
  {
    version: pkg.version,
    buildHash: BUILD_HASH,
    buildTime: BUILD_TIME
  },
  null,
  2
)

function emitVersionJsonPlugin() {
  return {
    name: 'emit-version-json',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.split('?')[0].endsWith('/version.json')) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(VERSION_PAYLOAD)
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: VERSION_PAYLOAD
      })
    },
    closeBundle() {
      const distSwPath = new URL('./dist/sw.js', import.meta.url)
      const distAssetsDir = new URL('./dist/assets', import.meta.url)
      if (fs.existsSync(distSwPath)) {
        let assetUrls = []
        if (fs.existsSync(distAssetsDir)) {
          assetUrls = fs
            .readdirSync(distAssetsDir)
            .filter((name) => /\.(js|mjs|css)$/.test(name))
            .map((name) => `./assets/${name}`)
        }
        const swContent = fs.readFileSync(distSwPath, 'utf8')
        const updated = swContent
          .replace(/japan-map-shell-[^']+/, `japan-map-shell-${pkg.version}-${BUILD_HASH}`)
          .replace(/japan-map-data-[^']+/, `japan-map-data-${pkg.version}-${BUILD_HASH}`)
          .replace(
            /const PRECACHE_ASSET_URLS = \[\];/,
            `const PRECACHE_ASSET_URLS = ${JSON.stringify(assetUrls)};`
          )
        fs.writeFileSync(distSwPath, updated, 'utf8')
      }
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), emitVersionJsonPlugin()],
  base: './',
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/
            },
            {
              name: 'vendor-maplibre',
              test: /node_modules[\\/]maplibre-gl[\\/]/
            },
            {
              name: 'vendor-icons',
              test: /node_modules[\\/]lucide-react[\\/]/
            }
          ]
        }
      }
    }
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_HASH__: JSON.stringify(BUILD_HASH),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME)
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './tests/setup.js',
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    isolate: true
  }
})
