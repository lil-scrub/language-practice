import { cpSync, createReadStream, existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const STROKES = join(__dirname, 'node_modules/hanzi-writer-data')

/** Serves hanzi-writer's stroke data at /strokes/字.json: one small file per character, fetched as needed. */
function strokeData(): Plugin {
  let outDir = ''
  return {
    name: 'stroke-data',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir)
    },
    configureServer(server) {
      server.middlewares.use('/strokes', (req, res) => {
        const file = join(STROKES, basename(decodeURIComponent(req.url ?? '')))
        if (!file.endsWith('.json') || !existsSync(file)) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'application/json')
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      // Single-character names only, which skips all.json and package.json.
      cpSync(STROKES, join(outDir, 'strokes'), {
        recursive: true,
        filter: (path) => path === STROKES || /^.\.json$/u.test(basename(path)),
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), strokeData()],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
})
