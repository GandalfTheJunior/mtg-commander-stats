import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const here = import.meta.dirname
const frontend = resolve(here, '../../../../frontend')

/** This folder has no dependencies of its own; packages resolve from the app. */
const appPackages = {
  name: 'app-packages',
  enforce: 'pre',
  resolveId(id, importer) {
    if (importer?.startsWith(here) && /^[@a-z]/.test(id) && !id.startsWith('@app/')) {
      return this.resolve(id, resolve(frontend, 'package.json'), { skipSelf: true })
    }
  },
}

/** Folds the build into one HTML file that opens without a server. */
const singleFile = {
  name: 'single-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = Object.values(bundle)
    const js = files.find(file => file.type === 'chunk').code.replaceAll('</script', '<\\/script')
    const css = files.find(file => file.fileName.endsWith('.css')).source
    const html = files.find(file => file.fileName.endsWith('.html')).source
      .replace(/\s*<(script|link)[^>]*(\/assets\/|assets\/)[^>]*>(<\/script>)?/g, '')
      .replace('</head>', () => `<style>${css}</style>\n</head>`)
      .replace('</body>', () => `<script type="module">${js}</script></body>`)
    writeFileSync(resolve(here, '../prototype.html'), html)
    for (const name of Object.keys(bundle)) delete bundle[name]
  },
}

export default {
  root: here,
  base: './',
  resolve: {
    alias: { '@app': resolve(frontend, 'src') },
  },
  build: { target: 'es2022', assetsInlineLimit: Infinity, emptyOutDir: false },
  plugins: [appPackages, singleFile],
}
