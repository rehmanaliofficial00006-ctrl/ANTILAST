// cr: ABDUL X TECH
// lib/abdulapi.js — connects Abdul MD to your private ABDUL X TECH API (Railway).
//
//  SET THESE 2 VARIABLES (Railway -> Variables, or .env):
//    ABDUL_API_URL = https://YOUR-API.up.railway.app
//    ABDUL_API_KEY = your secret key (or comma-separated keys for rotation)
//
//  Optional:
//    ABDUL_API_COMMANDS = 1 (set 0 to disable auto-registered API commands)
//    ABDUL_API_PUBLIC   = 1 (set 0 to make auto API commands owner-only)
//    ABDUL_API_SYNC_MS  = 600000 (periodic refresh interval in ms)
'use strict'
const fs = require('fs')
const path = require('path')

const HOSTS = /(^|\.)(api-faa\.my\.id|api\.nexray\.eu\.cc|api\.nexray\.web\.id)$/i
const NEXRAY_AI = /^\/ai\/(gpt|glm|simi|claude|copilot|deepseek|mathgpt|humaniz|summariz)/i
const DENY = new Set(['editfoto', 'aichat', 'txt2img', 'ytdl', 'ytmp3', 'ytmp4', 'ytmp4v2'])

const BASE = () => String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
const KEYS = () => String(process.env.ABDUL_API_KEY || '').split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean)
const KEY = () => KEYS()[0] || ''
const norm = (s) => String(s || '').toLowerCase().replace(/\.(json|php|js|html)$/, '').replace(/[^a-z0-9_-]/g, '')
const log = (...a) => console.log('[ABDUL-API]', ...a)

const origFetch = globalThis.fetch.bind(globalThis)
let T = null
let loading = null
let last = 0
let hooked = false
let syncTimer = null
let keyCursor = 0

// Discovered tools & runtime state
let discoveredTools = []
let discoveredMap = new Map()
let unavailableMap = new Map() // name -> reason (missing provider key on API server)
let syncedToolNames = new Set()
let lastSyncAt = 0
let lastSyncOk = false
let lastSyncError = ''
let localStats = { total: 0, ok: 0, errors: 0, perTool: {} }
const localLogs = []
const MAX_LOGS = 60

// Sensible aliases for common commands (only registered when not already taken by native plugins)
const ALIAS_TO_TOOL = {
  weather: 'cuaca',
  qr: 'qrcodegenerator',
  qrgen: 'qrcodegenerator',
  qrread: 'readqr',
  rbg: 'removebg',
  screenshot: 'ssweb',
  webshot: 'ssweb',
  ghstalk: 'githubstalk',
  igstalk: 'gistalk',
  short: 'shorturl',
  expand: 'urlexpand',
  yt: 'ytinfo',
  ig: 'igdl',
  fb: 'fbdl',
  tt: 'ttdl',
  x: 'twitterdl',
  wiki: 'wikipedia',
  dict: 'dictionary',
  prayer: 'prayertimes',
  namaz: 'prayertimes',
  tr: 'translate',
  sum: 'summarize',
  fixgrammar: 'grammar',
  ocrread: 'ocr',
  voice2text: 'transcribe',
  stt: 'transcribe',
  pdfsum: 'pdfsummary',
  webinfo: 'metaextract',
  article: 'webtext',
  cur: 'currency',
  rates: 'currency-live',
  ip: 'iplookup',
  passgen: 'password',
  pass: 'password',
  b64: 'base64',
  vcard: 'vcc',
  meme: 'randommeme',
  faketweet: 'tweet',
  welcomeimg: 'welcome-goodbye-image'
}

const MENU_CATEGORIES = [
  { id: 'ai', title: '🤖 AI & Artificial Intelligence' },
  { id: 'downloaders', title: '📥 Downloaders' },
  { id: 'youtube', title: '▶️ YouTube Tools' },
  { id: 'social', title: '📱 TikTok & Social Media' },
  { id: 'search', title: '🔎 Search Engines' },
  { id: 'image', title: '🖼️ Image & Photo Tools' },
  { id: 'audio', title: '🎧 Audio & Voice Tools' },
  { id: 'anime', title: '🌸 Anime & Entertainment' },
  { id: 'dev', title: '💻 Developer Tools' },
  { id: 'info', title: 'ℹ️ Information & Utilities' },
  { id: 'islam', title: '🕌 Islamic Tools' },
  { id: 'text', title: '✍️ Text & Generators' },
  { id: 'other', title: '🌐 Other APIs' }
]

function classifyToolCategory(tool) {
  const n = String(tool?.name || '').toLowerCase()
  const c = String(tool?.category || '').toLowerCase()
  if (['transcribe', 'tts'].includes(n) || c === 'audio') return 'audio'
  if (['ytdl', 'ytmp3', 'ytmp4', 'ytmp4v2', 'ytinfo', 'yttranscript', 'ytthumb', 'ytsearch'].includes(n)) return 'youtube'
  if (['ttdl', 'ttstalk', 'ttsearch', 'igdl', 'gistalk', 'fbdl', 'twitterdl', 'pinterest-video', 'pinterest-photo', 'capcut'].includes(n)) return 'social'
  if (c === 'downloader' || ['aio', 'mediafire', 'gitclone', 'web2zip'].includes(n)) return 'downloaders'
  if (c === 'ai' || ['aichat', 'gpt', 'llama-3.3-70b-versatile', 'blackboxai', 'gemini', 'openrouter', 'summarize', 'grammar', 'pdfsummary', 'ocr'].includes(n)) return 'ai'
  if (c === 'searching' || ['googlesearch', 'duckduckgo', 'npmsearch', 'aptoide', 'lyrics'].includes(n)) return 'search'
  if (c === 'image' || ['editfoto', 'sticker', 'removebg', 'ssweb', 'qrcodegenerator', 'readqr', 'imgtourl', 'welcome-goodbye-image', 'brat', 'qc', 'tweet', 'nulis', 'txt2img', 'randommeme', 'memegen'].includes(n)) return 'image'
  if (['quran', 'hadith', 'prayertimes'].includes(n)) return 'islam'
  if (n.startsWith('anime') || ['topanime', 'pokemon', 'joke', 'quote', 'lifefact', 'robloxstalk'].includes(n)) return 'anime'
  if (['githubstalk', 'whois', 'iplookup', 'metaextract', 'webtext', 'getpastebin', 'hash', 'base64', 'uuid', 'phishcheck', 'shorturl', 'urlexpand'].includes(n)) return 'dev'
  if (['translate', 'fancytext', 'morse', 'password', 'usernamegen', 'vcc'].includes(n)) return 'text'
  if (['cuaca', 'currency', 'currency-live', 'crypto', 'dictionary', 'wikipedia', 'country', 'holidays', 'time', 'bmi', 'recipe'].includes(n)) return 'info'
  return 'other'
}

function stateFile() {
  const dir = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..')
  return path.join(dir, 'database', 'abdulapi_state.json')
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
  } catch {
    return {}
  }
}

function saveState(patch) {
  try {
    const f = stateFile()
    const next = { ...loadState(), ...patch }
    fs.mkdirSync(path.dirname(f), { recursive: true })
    fs.writeFileSync(f + '.tmp', JSON.stringify(next, null, 2))
    fs.renameSync(f + '.tmp', f)
  } catch {}
}

function isCommandsEnabled() {
  if (process.env.ABDUL_API_COMMANDS === '0') return false
  const st = loadState()
  if (st.commandsEnabled === false) return false
  return true
}

function setCommandsEnabled(enabled) {
  saveState({ commandsEnabled: !!enabled })
  return isCommandsEnabled()
}

function redactSecrets(str) {
  let s = String(str || '')
  for (const k of KEYS()) {
    if (k.length >= 4) s = s.split(k).join('***')
  }
  return s
}

function recordLocalLog(endpoint, status, ms, ok, error = '') {
  localStats.total++
  if (ok) localStats.ok++
  else localStats.errors++
  localStats.perTool[endpoint] = (localStats.perTool[endpoint] || 0) + 1
  localLogs.unshift({
    at: new Date().toISOString(),
    endpoint,
    status,
    ms,
    ok,
    error: error ? redactSecrets(error).slice(0, 180) : ''
  })
  if (localLogs.length > MAX_LOGS) localLogs.length = MAX_LOGS
}

function authHeaders(extra = {}, keyOverride = '') {
  const h = { ...extra }
  const k = keyOverride || KEY()
  if (k) h['x-api-key'] = k
  return h
}

function withFetchKey(input, init) {
  const k = KEY()
  if (!k) return init
  const next = { ...(init || {}) }
  const baseHeaders = next.headers || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
  const h = new Headers(baseHeaders || {})
  if (!h.has('x-api-key') && !h.has('authorization')) h.set('x-api-key', k)
  next.headers = h
  return next
}

function isOwnApi(u) {
  const b = BASE()
  if (!b || !u) return false
  try { return new URL(u).origin === new URL(b).origin } catch { return false }
}

// Fetch any protected API endpoint (/api/*) with x-api-key header, retry & key rotation
async function fetchMeta(endpoint, { timeout = 15000, query = '', raw = false, method = 'GET', body = undefined, headers = {}, retries = 1 } = {}) {
  const base = BASE()
  if (!base) return { ok: false, status: 0, error: 'ABDUL_API_URL set nahi hai' }
  const clean = String(endpoint || '').replace(/^\/+/, '').replace(/^api\//, '')
  const qs = query ? (query.startsWith('?') ? query : '?' + query) : ''
  const url = `${base}/api/${clean}${qs}`

  const keys = KEYS()
  const maxAttempts = Math.max(1, Math.min(3, (retries || 0) + 1, Math.max(1, keys.length)))
  const t0 = Date.now()
  let lastRes = null

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const activeKey = keys.length ? keys[(keyCursor + attempt) % keys.length] : ''
    try {
      const reqHeaders = authHeaders({ ...headers }, activeKey)
      const fetchOpts = {
        method,
        headers: reqHeaders,
        signal: AbortSignal.timeout(timeout)
      }
      if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
        if (typeof body === 'string' || Buffer.isBuffer(body)) {
          fetchOpts.body = body
        } else {
          fetchOpts.body = JSON.stringify(body)
          if (!reqHeaders['Content-Type'] && !reqHeaders['content-type']) {
            reqHeaders['Content-Type'] = 'application/json'
          }
        }
      }

      const r = await origFetch(url, fetchOpts)
      const contentType = String(r.headers.get('content-type') || '').toLowerCase()

      if (raw) {
        const buffer = Buffer.from(await r.arrayBuffer())
        let data = null
        if (contentType.includes('application/json') || !r.ok) {
          try { data = JSON.parse(buffer.toString('utf8')) } catch {}
        }
        const ok = r.ok && data?.status !== false
        lastRes = { ok, status: r.status, contentType, buffer, data, error: data?.error || (!ok ? `HTTP ${r.status}` : '') }
      } else {
        let data = null
        try { data = await r.json() } catch {}
        const ok = r.ok && data?.status !== false
        lastRes = { ok, status: r.status, contentType, data, error: data?.error || (!ok ? `HTTP ${r.status}` : '') }
      }

      if (lastRes.ok) {
        if (keys.length > 1) keyCursor = (keyCursor + attempt) % keys.length
        recordLocalLog(clean || 'list', lastRes.status, Date.now() - t0, true)
        return lastRes
      }

      // Rotate key on 401/403/429 or retry on 5xx
      if ([401, 403, 429, 500, 502, 503, 504].includes(lastRes.status) && attempt + 1 < maxAttempts) {
        continue
      }
      recordLocalLog(clean || 'list', lastRes.status, Date.now() - t0, false, lastRes.error)
      return lastRes
    } catch (e) {
      const msg = redactSecrets(e?.message || String(e))
      lastRes = { ok: false, status: 0, error: msg }
      if (attempt + 1 < maxAttempts) continue
      recordLocalLog(clean || 'list', 0, Date.now() - t0, false, msg)
      return lastRes
    }
  }
  return lastRes || { ok: false, status: 0, error: 'Request failed' }
}

const getList = (opts) => fetchMeta('list', opts)
const getCompat = (opts) => fetchMeta('compat', opts)
const getStats = (opts) => fetchMeta('stats', opts)
const getRequests = (opts) => fetchMeta('requests', opts)
const getStatusDetail = (opts) => fetchMeta('status-detail', opts)
const getHealthCheck = (force = false, opts = {}) => fetchMeta('health-check', { ...opts, query: force ? 'force=1' : '' })

async function table() {
  if (!BASE()) return null
  if (T && Date.now() - last < 30 * 60e3) return T
  if (!loading) {
    loading = (async () => {
      try {
        if (!KEY()) log('Warning: ABDUL_API_KEY set nahi hai; private API requests reject hon gi.')
        const r = await getCompat({ timeout: 8000 })
        if (!r.ok || !r.data) throw new Error(r.data?.error || `HTTP ${r.status}`)
        T = { bridge: new Set((r.data.bridge || []).map(norm)) }
        last = Date.now()
      } catch (e) {
        last = Date.now() - 29 * 60e3 // try again in about a minute
        if (!T) log('API not reachable yet:', redactSecrets(e.message))
      }
      loading = null
      return T
    })()
  }
  return loading
}

// Returns the rewritten URL on YOUR API, or null if this request should go to the original provider.
function target(u) {
  try {
    const x = new URL(u)
    if (!HOSTS.test(x.hostname) || !T) return null
    const segs = x.pathname.split('/').filter(Boolean)
    const ok = T.bridge.has(norm(segs[segs.length - 1])) || (/nexray/i.test(x.hostname) && NEXRAY_AI.test(x.pathname))
    if (!ok) return null
    const b = new URL(BASE())
    x.protocol = b.protocol
    x.host = b.host
    if (!/^\/faa\//.test(x.pathname)) x.pathname = '/api' + x.pathname
    x.searchParams.delete('apikey')
    x.searchParams.delete('api_key')
    return x.href
  } catch { return null }
}
const hostOf = (u) => { try { return new URL(u).hostname } catch { return '' } }

function hookFetch() {
  globalThis.fetch = async function (input, init) {
    try {
      const u = typeof input === 'string' ? input : input instanceof URL ? input.href : (input && typeof input.url === 'string' ? input.url : '')
      if (u && BASE()) {
        if (isOwnApi(u)) {
          return origFetch(input, withFetchKey(input, init))
        }
        if (HOSTS.test(hostOf(u))) {
          await table()
          const t = target(u)
          if (t) {
            try {
              const r = await origFetch(t, withFetchKey(input, init))
              if (r.ok) return r
              log(`API returned ${r.status} for ${new URL(t).pathname}, using the original provider`)
            } catch (e) { log('API call failed, using the original provider:', redactSecrets(e.message)) }
          }
        }
      }
    } catch {}
    return origFetch(input, init)
  }
}

function hookAxios() {
  try {
    const axios = require('axios')
    if (axios.__abdulapi || typeof axios.getAdapter !== 'function') return
    const orig = axios.getAdapter(axios.defaults.adapter)
    axios.defaults.adapter = async (config) => {
      try {
        if (BASE() && config.url && /^https?:/i.test(config.url)) {
          const withKeyCfg = (url) => {
            const k = KEY()
            if (!k) return { ...config, url }
            const headers = { ...(config.headers || {}) }
            if (!headers['x-api-key'] && !headers['X-Api-Key'] && !headers.Authorization && !headers.authorization) {
              headers['x-api-key'] = k
            }
            return { ...config, url, headers }
          }
          if (isOwnApi(config.url)) {
            return orig(withKeyCfg(config.url))
          }
          if (HOSTS.test(hostOf(config.url))) {
            await table()
            const t = target(config.url)
            if (t) {
              try { return await orig(withKeyCfg(t)) } catch (e) { log('API call failed, using the original provider:', redactSecrets(e.message)) }
            }
          }
        }
      } catch {}
      return orig(config)
    }
    axios.__abdulapi = true
  } catch (e) { log('axios hook skipped:', e.message) }
}

function init() {
  if (hooked) return
  hooked = true
  try { if (global.APIs && !global.APIs.faa) global.APIs.faa = BASE() || 'https://api-faa.my.id' } catch {}
  if (!BASE()) return
  hookFetch()
  hookAxios()
  table().then((t) => { if (t) log(`Connected to ${BASE()} (${t.bridge.size} redirected routes)`) })

  // Periodic sync to detect newly added or removed custom APIs
  const intervalMs = Math.max(60000, parseInt(process.env.ABDUL_API_SYNC_MS || '600000', 10) || 600000)
  if (!syncTimer) {
    syncTimer = setInterval(() => { sync({ silent: true }).catch(() => {}) }, intervalMs)
    syncTimer.unref?.()
  }
}

// Turns tools of your API into bot commands (only names the bot does not already have).
async function sync({ silent = false } = {}) {
  if (!BASE()) return { ok: false, error: 'ABDUL_API_URL set nahi hai', added: 0, removed: 0, total: 0 }
  if (!isCommandsEnabled()) return { ok: true, disabled: true, added: 0, removed: 0, total: discoveredTools.length }
  try {
    const apistore = require('./apistore.js')
    const r = await getList({ timeout: 12000 })
    if (!r.ok || !r.data) throw new Error(r.error || r.data?.error || `HTTP ${r.status}`)

    const isPublic = process.env.ABDUL_API_PUBLIC !== '0'
    const tools = Array.isArray(r.data.tools) ? r.data.tools : []

    // Non-blocking check for missing provider keys on the API server
    const nextUnavail = new Map()
    try {
      const sd = await getStatusDetail({ timeout: 8000 })
      const missingTools = sd?.data?.missing_key_tools || sd?.data?.unavailable || {}
      if (Array.isArray(missingTools)) {
        for (const item of missingTools) {
          if (item?.name) nextUnavail.set(String(item.name).toLowerCase(), item.reason || item.missing_key || 'Provider key missing')
        }
      } else if (missingTools && typeof missingTools === 'object') {
        for (const [k, v] of Object.entries(missingTools)) {
          nextUnavail.set(String(k).toLowerCase(), typeof v === 'string' ? v : (v?.reason || 'Provider key missing'))
        }
      }
      // Also check providers array if present
      if (Array.isArray(sd?.data?.providers)) {
        for (const p of sd.data.providers) {
          if (p && p.configured === false && Array.isArray(p.tools)) {
            for (const tn of p.tools) nextUnavail.set(String(tn).toLowerCase(), `Requires ${p.env || p.name || 'provider key'}`)
          }
        }
      }
    } catch {}
    unavailableMap = nextUnavail

    const nextTools = []
    const nextMap = new Map()
    const nextSynced = new Set()
    let added = 0
    let removed = 0

    for (const t of tools) {
      const name = String(t?.name || '').trim().toLowerCase()
      if (!/^[a-z0-9_-]{2,32}$/.test(name)) continue
      const desc = String(t.desc || t.title || '').trim()
      const params = Array.isArray(t.params) ? t.params : []
      const item = {
        name,
        title: String(t.title || name),
        category: String(t.category || 'other'),
        menuCategory: classifyToolCategory(t),
        desc,
        params,
        path: t.path || `/api/${name}`,
        unavailableReason: unavailableMap.get(name) || ''
      }
      nextTools.push(item)
      nextMap.set(name, item)

      if (DENY.has(name)) continue
      if (!/^[a-z0-9_-]{2,24}$/.test(name)) continue
      if (apistore.commandTaken(name)) continue

      const existing = apistore.getEndpoint(name)
      const url = `${BASE()}/api/${name}`
      if (!existing || existing.url.startsWith(`${BASE()}/api/`)) {
        const res = apistore.setEndpoint(name, url, KEY())
        if (res.ok) {
          apistore.setPublic(name, isPublic)
          nextSynced.add(name)
          if (!existing) added++
        }
      }
    }

    // Detect removed/disabled endpoints that were previously synced from ABDUL_API_URL
    for (const prevName of syncedToolNames) {
      if (!nextMap.has(prevName)) {
        const ep = apistore.getEndpoint(prevName)
        if (ep && ep.url.startsWith(`${BASE()}/api/`)) {
          apistore.remove(prevName)
          removed++
        }
      }
    }

    discoveredTools = nextTools
    discoveredMap = nextMap
    syncedToolNames = nextSynced
    lastSyncAt = Date.now()
    lastSyncOk = true
    lastSyncError = ''

    if (!silent) log(`Synced ${nextTools.length} API tools (${added} new, ${removed} removed)`)
    return { ok: true, added, removed, total: nextTools.length }
  } catch (e) {
    lastSyncOk = false
    lastSyncError = redactSecrets(e.message)
    if (!silent) log('Command sync failed:', lastSyncError)
    return { ok: false, error: lastSyncError, added: 0, removed: 0, total: discoveredTools.length }
  }
}

function getToolDescriptor(name) {
  const n = String(name || '').trim().toLowerCase()
  return discoveredMap.get(n) || discoveredMap.get(ALIAS_TO_TOOL[n] || '') || null
}

function resolveAlias(cmd) {
  const n = String(cmd || '').trim().toLowerCase()
  return ALIAS_TO_TOOL[n] || null
}

function getDiscoveredTools() {
  return discoveredTools.slice()
}

function getMenuSections() {
  const sections = MENU_CATEGORIES.map((c) => ({ ...c, tools: [] }))
  const byId = new Map(sections.map((s) => [s.id, s]))
  for (const t of discoveredTools) {
    if (t.unavailableReason) continue
    const sec = byId.get(t.menuCategory) || byId.get('other')
    sec.tools.push(t)
  }
  return sections.filter((s) => s.tools.length > 0)
}

function getSyncState() {
  return {
    configured: !!BASE(),
    hasKey: KEYS().length > 0,
    keyCount: KEYS().length,
    enabled: isCommandsEnabled(),
    lastSyncAt,
    lastSyncOk,
    lastSyncError,
    totalDiscovered: discoveredTools.length,
    syncedCommands: syncedToolNames.size,
    unavailableCount: unavailableMap.size
  }
}

function getLocalStats() {
  return { ...localStats, perTool: { ...localStats.perTool } }
}

function getLocalLogs() {
  return localLogs.slice()
}

// Build accurate query params / POST payload from tool descriptor & WhatsApp message context
function buildToolParams(tool, rawText, quotedText = '') {
  const params = Array.isArray(tool?.params) ? tool.params : []
  const text = String(rawText || '').trim() || String(quotedText || '').trim()
  const out = {}
  if (!params.length) return { params: out, missing: null }

  // Parse explicit key=value pairs if user supplied them (e.g. from=USD to=PKR amount=10)
  const kvMatches = [...text.matchAll(/\b([a-zA-Z_][a-zA-Z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g)]
  if (kvMatches.length >= 2 || (kvMatches.length === 1 && params.includes(kvMatches[0][1]))) {
    let rest = text
    for (const m of kvMatches) {
      if (params.includes(m[1])) {
        out[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
        rest = rest.replace(m[0], '').trim()
      }
    }
    if (rest && !out[params[0]]) out[params[0]] = rest
    return { params: out, missing: null }
  }

  const tokens = text ? text.split(/\s+/) : []
  const name = tool.name

  // Specific multi-parameter mappings
  if (name === 'currency') {
    if (tokens.length >= 2) {
      out.from = tokens[0].toUpperCase()
      out.to = tokens[1].toUpperCase()
      if (tokens[2]) out.amount = tokens[2]
    } else if (tokens[0]) out.from = tokens[0]
    return { params: out, missing: (!out.from || !out.to) ? 'from to [amount]' : null }
  }

  if (name === 'currency-live') {
    if (tokens[0]) out.base = tokens[0].toUpperCase()
    if (tokens[1]) out.amount = tokens[1]
    return { params: out, missing: null }
  }

  if (name === 'crypto') {
    if (tokens[0]) out.coin = tokens[0].toLowerCase()
    if (tokens[1]) out.vs = tokens[1].toLowerCase()
    return { params: out, missing: !out.coin ? 'coin' : null }
  }

  if (name === 'quran') {
    const colon = text.match(/^(\d+)\s*[:/]\s*(\d+)$/)
    if (colon) {
      out.surah = colon[1]
      out.ayah = colon[2]
    } else {
      if (tokens[0]) out.surah = tokens[0]
      if (tokens[1]) out.ayah = tokens[1]
    }
    return { params: out, missing: (!out.surah || !out.ayah) ? 'surah ayah' : null }
  }

  if (name === 'hadith') {
    const books = new Set(['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'malik', 'nawawi', 'qudsi', 'dehlawi'])
    if (tokens.length >= 2 && books.has(tokens[0].toLowerCase()) && /^\d+$/.test(tokens[1])) {
      out.book = tokens[0].toLowerCase()
      out.number = tokens[1]
    } else if (text) {
      out.q = text
    }
    return { params: out, missing: (!out.q && (!out.book || !out.number)) ? 'book number | query' : null }
  }

  if (name === 'prayertimes') {
    if (tokens[0]) out.city = tokens[0]
    if (tokens[1]) out.country = tokens.slice(1).join(' ')
    return { params: out, missing: !out.city ? 'city [country]' : null }
  }

  if (name === 'wikipedia') {
    if (tokens.length >= 2 && /^[a-z]{2,3}$/i.test(tokens[0])) {
      out.lang = tokens[0].toLowerCase()
      out.q = tokens.slice(1).join(' ')
    } else if (text) {
      out.q = text
    }
    return { params: out, missing: !out.q ? 'topic' : null }
  }

  if (name === 'translate') {
    if (tokens.length >= 2 && /^[a-z]{2,5}(?:-[a-z]{2,4})?$/i.test(tokens[0])) {
      out.to = tokens[0].toLowerCase()
      out.text = tokens.slice(1).join(' ')
    } else if (text) {
      out.to = 'en'
      out.text = text
    }
    return { params: out, missing: !out.text ? '[lang] text' : null }
  }

  if (name === 'tts') {
    if (tokens.length >= 2 && /^[a-z]{2}(?:-[a-z]{2})?$/i.test(tokens[0])) {
      out.lang = tokens[0].toLowerCase()
      out.text = tokens.slice(1).join(' ')
    } else if (text) {
      out.text = text
    }
    return { params: out, missing: !out.text ? '[lang] text' : null }
  }

  if (name === 'holidays') {
    if (tokens[0]) out.country = tokens[0].toUpperCase()
    if (tokens[1]) out.year = tokens[1]
    return { params: out, missing: !out.country ? 'countryCode [year]' : null }
  }

  if (name === 'bmi') {
    if (tokens[0]) out.weight = tokens[0]
    if (tokens[1]) out.height = tokens[1]
    return { params: out, missing: (!out.weight || !out.height) ? 'weight_kg height_cm' : null }
  }

  if (name === 'hash') {
    const algos = new Set(['md5', 'sha1', 'sha256', 'sha512'])
    if (tokens.length >= 2 && algos.has(tokens[0].toLowerCase())) {
      out.algo = tokens[0].toLowerCase()
      out.text = tokens.slice(1).join(' ')
    } else if (text) {
      out.algo = 'sha256'
      out.text = text
    }
    return { params: out, missing: !out.text ? '[algo] text' : null }
  }

  if (name === 'base64' || name === 'morse') {
    if (tokens.length >= 2 && /^(encode|decode)$/i.test(tokens[0])) {
      out.mode = tokens[0].toLowerCase()
      out.text = tokens.slice(1).join(' ')
    } else if (text) {
      out.mode = 'encode'
      out.text = text
    }
    return { params: out, missing: !out.text ? '[encode|decode] text' : null }
  }

  if (name === 'memegen' || name === 'welcome-goodbye-image' || name === 'qc' || name === 'tweet' || name === 'vcc') {
    const parts = text.split('|').map((s) => s.trim())
    params.forEach((p, idx) => {
      if (p === 'format') out.format = 'png'
      else if (parts[idx]) out[p] = parts[idx]
    })
    if (params.includes('format') && !out.format) out.format = 'png'
    return { params: out, missing: !out[params[0]] ? params.filter((p) => p !== 'format').join(' | ') : null }
  }

  if (name === 'editfoto') {
    const urlMatch = text.match(/https?:\/\/\S+/i)
    const styles = new Set(['hijab', 'ghibli', 'figure', 'japanese', 'blonde', 'mekah', 'hd', 'cartoon', 'sketch'])
    let rest = text
    if (urlMatch) {
      out.url = urlMatch[0]
      rest = text.replace(urlMatch[0], '').trim()
    }
    if (rest) {
      if (styles.has(rest.toLowerCase())) out.style = rest.toLowerCase()
      else out.prompt = rest
    }
    return { params: out, missing: null }
  }

  if (name === 'sticker') {
    const urlMatch = text.match(/https?:\/\/\S+/i)
    let rest = text
    if (urlMatch) {
      out.url = urlMatch[0]
      rest = text.replace(urlMatch[0], '').trim()
    }
    if (rest) {
      const [pack, author] = rest.split('|').map((s) => s.trim())
      if (pack) out.pack = pack
      if (author) out.author = author
    }
    return { params: out, missing: null }
  }

  // Request PNG binary for canvas/card tools that support format=png
  if (['nulis', 'brat'].includes(name)) {
    if (text) out[params[0]] = text
    out.format = 'png'
    return { params: out, missing: !text ? params[0] : null }
  }

  // URL-first tools (may also receive optional second param like lang/type)
  if (params[0] === 'url') {
    const urlMatch = text.match(/https?:\/\/\S+/i)
    if (urlMatch) {
      out.url = urlMatch[0]
      const rest = text.replace(urlMatch[0], '').trim()
      if (rest && params[1]) out[params[1]] = rest
    } else if (text && /^https?:\/\//i.test(text)) {
      out.url = text
    } else if (text && params[1] && !/\s/.test(text)) {
      // Optional arg when media is quoted
      out[params[1]] = text
    }
    return { params: out, missing: null }
  }

  // Single / primary-parameter tools (q, text, prompt, username, domain, ip, word, city, name, tz, limit, day)
  const optionalNoArg = ['usernamegen', 'password', 'currency-live', 'topanime', 'animeseason', 'animeschedule']
  if (text) {
    out[params[0]] = text
  } else if (!optionalNoArg.includes(name)) {
    return { params: out, missing: params[0] }
  }
  return { params: out, missing: null }
}

module.exports = {
  init,
  sync,
  target,
  table,
  fetchMeta,
  authHeaders,
  getList,
  getCompat,
  getStats,
  getRequests,
  getStatusDetail,
  getHealthCheck,
  getToolDescriptor,
  resolveAlias,
  getDiscoveredTools,
  getMenuSections,
  getSyncState,
  getLocalStats,
  getLocalLogs,
  isCommandsEnabled,
  setCommandsEnabled,
  buildToolParams,
  classifyToolCategory,
  MENU_CATEGORIES,
  ALIAS_TO_TOOL,
  DENY
}
