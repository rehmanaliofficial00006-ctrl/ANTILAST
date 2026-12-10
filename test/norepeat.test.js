// Test for Phase 9: lib/norepeat.js
'use strict'

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdulmd-nr-test-'))
process.env.OWNER_NUMBER = '923000000000'
process.env.DATA_DIR = tmpDir

const norepeat = require('../lib/norepeat.js')

async function run() {
  // 1) 100-item list, 1,000 picks for chat A
  const items = Array.from({ length: 100 }, (_, i) => `Item-${i}`)
  const chatA = '120363000000000001@g.us'
  const chatB = '923001112233@s.whatsapp.net'

  const picksA = []
  for (let i = 0; i < 1000; i++) {
    picksA.push(norepeat.pick('testcmd', chatA, items))
  }

  // (1) No item repeats within any window of 11 picks (gap >= 10)
  for (let i = 0; i <= picksA.length - 11; i++) {
    const win = picksA.slice(i, i + 11)
    const uniq = new Set(win)
    assert.strictEqual(uniq.size, 11, `Repeat detected inside 11-pick window at index ${i}: ${win.join(', ')}`)
  }

  // (2) Every item appears once per 100-item cycle before any repeat in a cycle
  for (let cycle = 0; cycle < 10; cycle++) {
    const slice = picksA.slice(cycle * 100, (cycle + 1) * 100)
    assert.strictEqual(new Set(slice).size, 100, `Cycle ${cycle} did not cover all 100 items before repeating`)
  }

  // (3) Two different chats keep separate histories
  const seenB = new Set()
  for (let i = 0; i < 100; i++) {
    seenB.add(norepeat.pick('testcmd', chatB, items))
  }
  assert.strictEqual(seenB.size, 100, 'Chat B should have its own independent 100-item cycle')

  // (4) State survives a reload from DATA_DIR/norepeat.json
  const nrFile = path.join(tmpDir, 'norepeat.json')
  assert.ok(fs.existsSync(nrFile), 'DATA_DIR/norepeat.json must exist')
  const firstNext = norepeat.pick('reloadcmd', chatA, items)
  norepeat._resetCache()
  const afterReload = []
  for (let i = 0; i < 99; i++) {
    afterReload.push(norepeat.pick('reloadcmd', chatA, items))
  }
  assert.ok(!afterReload.includes(firstNext), 'Item picked before reload must not repeat within remaining 99 items of cycle after reload')

  // (5) Online API pickUniqueApi deduplication (retries up to 3 times)
  let seq = 0
  const apiSequence = ['u1', 'u1', 'u2']
  const r1 = await norepeat.pickUniqueApi('meme', chatA, async () => ({ url: apiSequence[seq++] }), (x) => x.url)
  assert.strictEqual(r1.url, 'u1')
  const r2 = await norepeat.pickUniqueApi('meme', chatA, async () => ({ url: apiSequence[seq++] }), (x) => x.url)
  assert.strictEqual(r2.url, 'u2', 'pickUniqueApi should retry and skip already-seen u1')

  console.log('✅ test/norepeat.test.js PASSED (1000 picks, 0 window violations, reload & API dedup verified)')
}

run().finally(() => {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
})
