import fs from 'node:fs'
import { positions } from './positions.js'
const groups = JSON.parse(fs.readFileSync('data/earlier.json'))
const i = Number(process.argv[2])
const rows = groups[i].slice(-1600)
const output = rows.map((g) => positions(g))
fs.writeFileSync('data/board' + i + '.json', JSON.stringify(output))
