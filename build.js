import fs from 'node:fs'
import { build } from 'esbuild'
const read = (p) => fs.readFileSync(p, 'utf8')
const pieces = Object.fromEntries(
  [
    ...read('node_modules/chessboard-element/lib/wikipedia-pieces-svg.js').matchAll(
      /(\w\w): svg `([\s\S]*?)`/g,
    ),
  ].map(([, id, svg]) => [id, svg]),
)
if (Object.keys(pieces).length !== 12) throw Error('Missing chess pieces')
const worker = await build({
  entryPoints: ['import-worker.js'],
  bundle: true,
  write: false,
  minify: true,
})
const js = await build({
  entryPoints: ['app.js'],
  bundle: true,
  write: false,
  minify: true,
  define: {
    IMPORT_WORKER: JSON.stringify(worker.outputFiles[0].text),
    REFERENCE_ROWS: JSON.stringify(
      read('demo/reference.pgn')
        .trim()
        .split(/\n\n(?=\[Event)/)
        .map((p) => ({
          players: [...p.matchAll(/\[(?:White|Black) "(.*)"\]/g)].map((m) => m[1]),
          line: p.split('\n\n')[1].replace(/\d+\. | \*$/g, ''),
        })),
    ),
    MIDNET: JSON.stringify(fs.readFileSync('middle/weights.bin').toString('base64')),
    NETWORK: JSON.stringify(fs.readFileSync('neural/weights.bin').toString('base64')),
    ACCOUNTS: JSON.stringify(read('neural/roster.txt').trim().split('\n')),
    PIECES: JSON.stringify(pieces),
  },
})
const font = (p) =>
  'data:font/woff2;base64,' +
  fs.readFileSync('node_modules/@fontsource' + p + '.woff2').toString('base64')
const css = read('style.css')
  .replace('GROTESK', font('-variable/space-grotesk/files/space-grotesk-latin-wght-normal'))
  .replace('MONO', font('/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal'))
const notices = [
  'chess.js/LICENSE',
  'chessboard-element/LICENSE.md',
  '@fontsource/ibm-plex-mono/LICENSE',
  '@fontsource-variable/space-grotesk/LICENSE',
]
  .map((p) => p + '\n' + read('node_modules/' + p))
  .join('\n\n')
fs.writeFileSync(
  'index.html',
  read('template.html')
    .replace(
      '</body>',
      () => '<script type="text/plain" id="licenses">' + notices + '</script></body>',
    )
    .replace('/*css*/', () => css)
    .replace('/*js*/', () => js.outputFiles[0].text),
)
