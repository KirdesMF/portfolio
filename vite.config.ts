import fs from 'node:fs'
import path from 'node:path'
import { cloudflare } from '@cloudflare/vite-plugin'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

function labCaptureDevPlugin(): Plugin {
  return {
    name: 'lab-capture-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__lab-capture', (req, res, next) => {
        if (req.method !== 'POST') return next()
        const url = new URL(req.url ?? '', 'http://localhost')
        const slug = url.searchParams.get('slug') ?? ''
        const ext = url.searchParams.get('ext') ?? ''
        if (
          !/^[a-z0-9-]+$/.test(slug) ||
          !/^(mp4|webm|webp)$/.test(ext)
        ) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: 'Invalid slug or ext' }))
          return
        }

        const chunks: Array<Buffer> = []
        req.on('data', (chunk: Buffer) => chunks.push(chunk))
        req.on('end', () => {
          const buf = Buffer.concat(chunks)
          const dir = path.resolve(process.cwd(), 'public/lab')
          fs.mkdirSync(dir, { recursive: true })
          const filePath = path.join(dir, `${slug}.${ext}`)
          fs.writeFileSync(filePath, buf)
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              path: `/lab/${slug}.${ext}`,
              bytes: buf.length,
            }),
          )
        })
      })
    },
  }
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    labCaptureDevPlugin(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      strategy: ['url', 'cookie', 'preferredLanguage', 'baseLocale'],
      emitTsDeclarations: true,
    }),
    devtools(),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})
