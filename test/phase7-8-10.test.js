// Tests for Phases 7, 8, and 10
'use strict'

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdulmd-p7810-test-'))
process.env.OWNER_NUMBER = '923000000000'
process.env.DATA_DIR = tmpDir

const cmdstats = require('../lib/cmdstats.js')
const didyoumean = require('../lib/didyoumean.js')
const ratelimit = require('../lib/ratelimit.js')
const i18n = require('../lib/i18n.js')
const channelctx = require('../lib/channelctx.js')
const modernmenu = require('../lib/modernmenu.js')
const hm = require('../lib/haimiyamenu.js')

async function run() {
  // === PHASE 7 ===
  // 1. Command health auto-disable after 10 failures in 1 hour + re-enable
  cmdstats.hit('broken_cmd', '923001234567@s.whatsapp.net')
  for (let i = 0; i < 9; i++) {
    const res = cmdstats.recordFailure('broken_cmd', `err-${i}`)
    assert.strictEqual(res.autoDisabled, false)
  }
  const res10 = cmdstats.recordFailure('broken_cmd', 'err-10')
  assert.strictEqual(res10.autoDisabled, true)
  assert.strictEqual(cmdstats.isAutoDisabled('broken_cmd'), true)
  assert.strictEqual(cmdstats.enableCommand('broken_cmd'), true)
  assert.strictEqual(cmdstats.isAutoDisabled('broken_cmd'), false)

  // 2. Did you mean
  const suggestions = didyoumean.suggest('menyu', ['menu', 'ping', 'alive', 'allmenu'])
  assert.ok(suggestions.includes('menu'), 'didyoumean should suggest menu for menyu')
  assert.ok(suggestions.length <= 3)

  // 3. Rate limiter
  const testSender = '923009998877@s.whatsapp.net'
  for (let i = 0; i < ratelimit.USER_POINTS; i++) {
    const r = await ratelimit.check(testSender, testSender, false)
    assert.strictEqual(r.allowed, true)
  }
  const blocked1 = await ratelimit.check(testSender, testSender, false)
  assert.strictEqual(blocked1.allowed, false)
  assert.strictEqual(blocked1.notify, true)
  const blocked2 = await ratelimit.check(testSender, testSender, false)
  assert.strictEqual(blocked2.allowed, false)
  assert.strictEqual(blocked2.notify, false)
  const ownerOk = await ratelimit.check(testSender, testSender, true)
  assert.strictEqual(ownerOk.allowed, true)

  // 4. Language switch
  i18n.setUserLang(testSender, 'en')
  assert.strictEqual(i18n.getUserLang(testSender), 'en')
  i18n.setUserLang(testSender, 'ur')
  assert.strictEqual(i18n.getUserLang(testSender), 'ur')

  // === PHASE 8 ===
  assert.strictEqual(channelctx.validateChannel({ name: '', link: 'https://whatsapp.com/channel/abcdefgh', jid: '120363000000000001@newsletter' }).ok, false)
  assert.strictEqual(channelctx.validateChannel({ name: 'Test', link: 'https://evil.com/x', jid: '120363000000000001@newsletter' }).ok, false)
  assert.strictEqual(channelctx.validateChannel({ name: 'Test', link: 'https://whatsapp.com/channel/abcdefgh', jid: '12345@s.whatsapp.net' }).ok, false)

  const added = channelctx.addChannel({
    name: 'Abdul MD Official',
    link: 'https://whatsapp.com/channel/0029VaTestChannel123',
    jid: '120363424132521336@newsletter'
  })
  assert.strictEqual(added.ok, true)
  channelctx.setDefaultChannel(added.channel.id)
  channelctx.setToggles({ showMenuButton: true, showForwardLabel: true, forwardScope: 'menu' })

  const ctxMenuOn = channelctx.channelContext({ mentionedJid: [] }, { isMenu: true })
  assert.strictEqual(ctxMenuOn.isForwarded, true)
  assert.strictEqual(ctxMenuOn.forwardingScore, 1)
  assert.strictEqual(ctxMenuOn.forwardedNewsletterMessageInfo.newsletterJid, '120363424132521336@newsletter')

  const ctxReplyWhenMenuOnly = channelctx.channelContext({ mentionedJid: [] }, { isMenu: false })
  assert.strictEqual(ctxReplyWhenMenuOnly.isForwarded, undefined)

  channelctx.setToggles({ showForwardLabel: false })
  const ctxOff = channelctx.channelContext({ mentionedJid: [] }, { isMenu: true })
  assert.strictEqual(ctxOff.isForwarded, undefined)

  const btns = modernmenu.buildMainMenuButtons()
  const viewBtn = btns.find((b) => b.name === 'cta_url')
  assert.ok(viewBtn, 'Main menu buttons must include cta_url View Channel button when enabled')
  const params = JSON.parse(viewBtn.buttonParamsJson)
  assert.strictEqual(params.display_text, '📢 View Channel')
  assert.strictEqual(params.url, 'https://whatsapp.com/channel/0029VaTestChannel123')

  // === PHASE 10 ===
  const aiCmds = ['zebra', 'abdul', 'bard', 'abdulai', 'blackbox']
  const rendered = hm.section('ai', aiCmds, '.')
  assert.ok(!/\d+\.\s+\./.test(rendered), 'Category menu must not have numbered commands like "1. .cmd"')
  const cmdLines = rendered.split('\n').filter((l) => l.startsWith('🔹 '))
  assert.strictEqual(cmdLines.length, aiCmds.length, 'Every command line must start with "🔹 "')
  assert.deepStrictEqual(
    cmdLines.map((l) => l.slice('🔹 .'.length)),
    [...aiCmds].sort((a, b) => a.localeCompare(b)),
    'Commands must be sorted A-Z and appear once'
  )
  assert.ok(rendered.endsWith('\n\n↩️ .menu'), 'Category menu must end with ↩️ .menu')

  const manyCmds = Array.from({ length: 320 }, (_, i) => `cmd_${String(i).padStart(3, '0')}`)
  const p1 = hm.paginateSection('tools', manyCmds, '.', 1, 150)
  assert.strictEqual(p1.totalPages, 3)
  assert.strictEqual(p1.hasNext, true)
  assert.strictEqual(p1.nextPage, 2)
  assert.ok(p1.text.includes('• Page 1/3'), 'Long category header must show Page 1/3')

  console.log('✅ test/phase7-8-10.test.js PASSED')
}

run().finally(() => {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
})
