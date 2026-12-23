import fs from 'node:fs'
import { parseGame } from '../database.js'
const { refs, tests } = JSON.parse(fs.readFileSync('evidence/blitz.json'))
const lines = [...refs, ...tests.map((t) => parseGame(t.pgn))].map((x) =>
  x.line.split(' ').slice(0, 32).join(' '),
)
fs.writeFileSync('data/policy-exclude.txt', lines.join('\n'))
