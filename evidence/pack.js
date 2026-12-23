import { parseGame, splitPGN } from '../database.js'
import fs from 'node:fs'
const all = splitPGN(fs.readFileSync('data/timed-engine.pgn', 'utf8'))
const refs = all.slice(0, 700).map(parseGame)
const tests = JSON.parse(fs.readFileSync('data/timed-key.json')).map(([name, side], i) => ({
  name,
  side,
  pgn: all[700 + i],
}))
fs.writeFileSync('evidence/blitz.json', JSON.stringify({ refs, tests }))
