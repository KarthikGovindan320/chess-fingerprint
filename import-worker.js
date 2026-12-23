import { splitPGN, parseGame } from './database.js'
self.onmessage = async ({ data: files }) => {
  try {
    const records = []
    let bad = 0,
      total = 0
    for (const file of files) {
      const raw = await file.arrayBuffer()
      let text
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(raw)
      } catch {
        text = new TextDecoder('windows-1252').decode(raw)
      }
      const list = splitPGN(text)
      for (const part of list) {
        try {
          records.push(parseGame(part))
        } catch {
          bad++
        }
        if (++total % 25 === 0) postMessage({ total, bad })
      }
    }
    postMessage({ records, bad, total })
  } catch (e) {
    postMessage({ error: e.message })
  }
}
