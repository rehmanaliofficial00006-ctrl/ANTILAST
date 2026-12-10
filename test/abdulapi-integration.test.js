'use strict'
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const http = require('http')

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdulapi-int-'))
process.env.DATA_DIR = tmpDir

const VALID_KEY = 'test-abdul-api-secret-key-001'
const BAD_KEY = 'wrong-stale-key-000'

function startTestApiServer() {
  const fullApiCorePath = path.resolve(__dirname, '../../FULLMDAPI-main/lib/core.js')
  const hasFullApi = fs.existsSync(fullApiCorePath)
  if (hasFullApi) {
    process.env.API_KEYS = VALID_KEY
    process.env.OWNER_MENU_PASSWORD = 'Strong-Owner-Test-Pass99!'
    const core = require(fullApiCorePath)
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1')
      const pathname = u.pathname.replace(/^\/api\/?/, '')
      const query = Object.fromEntries(u.searchParams.entries())
      const r = await core.handle(pathname, query, '127.0.0.1', { headers: req.headers })
      res.writeHead(r.status, r.headers)
      res.end(r.body)
    })
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, isReal: true })))
  }

  // Standalone fallback mock when FULLMDAPI-main is not adjacent
  const tools = [
    { name: 'qrcodegenerator', title: 'QR Code Generator', category: 'image', params: ['text'], desc: 'Make QR PNG' },
    { name: 'vcc', title: 'VCard Generator', category: 'image', params: ['name', 'phone'], desc: 'Contact vcf' },
    { name: 'hash', title: 'Hash Generator', category: 'tools', params: ['text', 'algo'], desc: 'Hash text' },
    { name: 'currency', title: 'Currency Converter', category: 'tools', params: ['from', 'to', 'amount'], desc: 'Convert currency' },
    { name: 'editfoto', title: 'AI Photo Edit', category: 'image', params: ['url', 'prompt', 'style'], desc: 'AI edit' }
  ]
  const server = http.createServer((req, res) => {
    const key = req.headers['x-api-key']
    if (key !== VALID_KEY) {
      res.writeHead(401, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: false, error: 'Invalid API key' }))
    }
    const u = new URL(req.url, 'http://127.0.0.1')
    if (u.pathname === '/api/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, tools }))
    }
    if (u.pathname === '/api/compat') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, bridge: ['gpt'] }))
    }
    if (u.pathname === '/api/health-check') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, ok: true }))
    }
    if (u.pathname === '/api/status-detail') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, providers: [{ name: 'gemini', configured: false, tools: ['editfoto'] }] }))
    }
    if (u.pathname === '/api/stats') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, total_requests: 5, uptime_seconds: 10 }))
    }
    if (u.pathname === '/api/requests') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, requests: [] }))
    }
    if (u.pathname === '/api/qrcodegenerator') {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    }
    if (u.pathname === '/api/vcc') {
      res.writeHead(200, { 'Content-Type': 'text/vcard' })
      return res.end('BEGIN:VCARD\nVERSION:3.0\nFN:Test\nEND:VCARD\n')
    }
    if (u.pathname === '/api/hash') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: true, result: { algo: u.searchParams.get('algo') || 'sha256', hash: 'abc123' } }))
    }
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: false, error: 'Not found' }))
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, isReal: false })))
}

;(async () => {
  // 1) Startup safety when ABDUL_API_URL is unset
  delete process.env.ABDUL_API_URL
  delete process.env.ABDUL_API_KEY
  const abdulapi = require('../lib/abdulapi.js')
  const apicommands = require('../lib/apicommands.js')
  const apimenu = require('../plugins/info/apimenu.js')
  const adminPlugin = require('../plugins/owner/abdulapi-admin.js')

  const emptySync = await abdulapi.sync({ silent: true })
  assert.strictEqual(emptySync.ok, false)

  // 2) Start real FULLMDAPI (or standalone mock) and configure key rotation (bad key first, valid key second)
  const { server, isReal } = await startTestApiServer()
  try {
    const port = server.address().port
    process.env.ABDUL_API_URL = `http://127.0.0.1:${port}`
    process.env.ABDUL_API_KEY = `${BAD_KEY},${VALID_KEY}`
    process.env.ABDUL_API_COMMANDS = '1'
    process.env.ABDUL_API_PUBLIC = '1'

    abdulapi.init()
    const syncRes = await abdulapi.sync({ silent: true })
    assert.strictEqual(syncRes.ok, true, `Sync failed: ${syncRes.error}`)
    assert.ok(syncRes.total >= 5, `Expected discovered tools, got ${syncRes.total}`)
    if (isReal) {
      assert.ok(syncRes.total >= 90, `Expected 90+ real FULLMDAPI tools, got ${syncRes.total}`)
    }

    // 3) Parameter mapping tests
    const curTool = abdulapi.getToolDescriptor('currency')
    assert.deepStrictEqual(abdulapi.buildToolParams(curTool, 'USD PKR 100').params, { from: 'USD', to: 'PKR', amount: '100' })
    if (isReal) {
      const quranTool = abdulapi.getToolDescriptor('quran')
      assert.deepStrictEqual(abdulapi.buildToolParams(quranTool, '1:1').params, { surah: '1', ayah: '1' })
      const hadithTool = abdulapi.getToolDescriptor('hadith')
      assert.deepStrictEqual(abdulapi.buildToolParams(hadithTool, 'bukhari 1').params, { book: 'bukhari', number: '1' })
      const trTool = abdulapi.getToolDescriptor('translate')
      assert.deepStrictEqual(abdulapi.buildToolParams(trTool, 'ur Hello world').params, { to: 'ur', text: 'Hello world' })
    }

    // 4) Execute binary image command (.qrcodegenerator) & alias (.qr)
    const sent = []
    const fakeSock = {
      async sendMessage(jid, content) { sent.push({ jid, content }); return {} }
    }
    const mkCtx = (command, text) => ({
      sock: fakeSock,
      msg: { key: { remoteJid: '123@s.whatsapp.net', id: 'm1' }, message: {} },
      from: '123@s.whatsapp.net',
      isOwner: true,
      prefix: '.',
      command,
      text,
      reply: async (t) => { sent.push({ reply: t }); return {} }
    })

    const qrCmd = apicommands.resolve('qr')
    assert.ok(qrCmd, 'Expected .qr alias to resolve to qrcodegenerator')
    await qrCmd.run(mkCtx('qr', 'https://example.com'))
    const qrMsg = sent.pop()
    assert.ok(Buffer.isBuffer(qrMsg.content?.image), 'Expected PNG Buffer from qrcodegenerator')

    // 5) Execute document command (.vcc)
    const vccCmd = apicommands.resolve('vcc')
    assert.ok(vccCmd)
    await vccCmd.run(mkCtx('vcc', 'Abdul | +923001234567'))
    const vccMsg = sent.pop()
    assert.ok(Buffer.isBuffer(vccMsg.content?.document), 'Expected VCF document Buffer from vcc')

    // 6) Execute JSON command (.hash)
    const hashCmd = apicommands.resolve('hash')
    assert.ok(hashCmd)
    await hashCmd.run(mkCtx('hash', 'sha256 hello'))
    const hashMsg = sent.pop()
    assert.ok(String(hashMsg.reply || '').includes('Hash'), 'Expected formatted JSON reply for hash')

    // 7) Missing parameter returns friendly usage (no crash)
    await hashCmd.run(mkCtx('hash', ''))
    const missMsg = sent.pop()
    assert.ok(String(missMsg.reply || '').includes('Usage:'), 'Expected usage prompt on missing param')

    // 8) Menu & owner management commands (.apimenu, .apistatus, .apitest, .apion/.apioff, .apilogs)
    await apimenu.run(mkCtx('apimenu', '1'))
    const menuMsg = sent.pop()
    assert.ok(String(menuMsg.reply || '').includes('ABDUL X TECH API') || String(menuMsg.reply || '').includes('ᴀʙᴅᴜʟ x ᴛᴇᴄʜ ᴀᴘɪ'), 'Expected ABDUL X TECH API menu header')

    await adminPlugin.run(mkCtx('apistatus', ''))
    const stMsg = sent.pop()
    assert.ok(String(stMsg.reply || '').includes('ABDUL X TECH API STATUS'))
    assert.ok(!String(stMsg.reply).includes(VALID_KEY), 'API key must never be exposed')

    await adminPlugin.run(mkCtx('apitest', ''))
    const testMsg = sent.pop()
    assert.ok(String(testMsg.reply || '').includes('API Connectivity OK'))

    await adminPlugin.run(mkCtx('apioff', ''))
    assert.strictEqual(abdulapi.isCommandsEnabled(), false)
    assert.strictEqual(apicommands.resolve('hash'), null)

    await adminPlugin.run(mkCtx('apion', ''))
    assert.strictEqual(abdulapi.isCommandsEnabled(), true)
    assert.ok(apicommands.resolve('hash'))

    // 9) Unreachable API server never crashes
    process.env.ABDUL_API_URL = 'http://127.0.0.1:1'
    const downSync = await abdulapi.sync({ silent: true })
    assert.strictEqual(downSync.ok, false)

    console.log(`PASS: abdulapi-integration.test.js (${isReal ? 'real FULLMDAPI' : 'mock'}, ${syncRes.total} endpoints, binary/json/menu/admin/key-rotation/downtime verified)`)
  } finally {
    server.close()
    try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
  }
})().catch((err) => {
  console.error('FAIL: abdulapi-integration.test.js ->', err)
  process.exit(1)
})
