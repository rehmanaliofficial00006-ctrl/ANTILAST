// cr: Abdul MD
// lib/norepeat.js — Per-chat Shuffle-Bag Random Content Picker + API Deduplicator
'use strict'

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { resolveDataPath, writeJsonSync } = require('./atomic')

const DATA_FILE_NAME = 'norepeat.json'
const CONTENT_DIR = path.join(__dirname, 'data', 'content')
const MAX_INACTIVE_MS = 30 * 24 * 60 * 60 * 1000 // 30 days
const RECENT_WINDOW = 10 // gap of at least 10 other items before repeat
const API_RECENT_MAX = 50

let dbCache = null
let dbPathCache = null
let activeCtx = { chatId: 'global', command: '' }
const warnedSmall = new Set()
const contentCache = new Map()

function filePath() {
  const p = resolveDataPath(DATA_FILE_NAME)
  if (dbPathCache && dbPathCache !== p) {
    dbCache = null
  }
  dbPathCache = p
  return p
}

function loadDb() {
  const p = filePath()
  if (dbCache) return dbCache
  try {
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, 'utf8'))
      if (raw && typeof raw === 'object') {
        dbCache = {
          lists: raw.lists && typeof raw.lists === 'object' ? raw.lists : {},
          apis: raw.apis && typeof raw.apis === 'object' ? raw.apis : {}
        }
        return dbCache
      }
    }
  } catch {}
  dbCache = { lists: {}, apis: {} }
  return dbCache
}

function pruneOld(db, now = Date.now()) {
  for (const bucket of [db.lists, db.apis]) {
    for (const k of Object.keys(bucket)) {
      const entry = bucket[k]
      if (!entry || typeof entry.lastUsed !== 'number' || now - entry.lastUsed > MAX_INACTIVE_MS) {
        delete bucket[k]
      }
    }
  }
}

function saveDb(db) {
  pruneOld(db)
  try {
    writeJsonSync(filePath(), db)
  } catch {}
}

function shuffle(arr) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1)
    const tmp = a[i]
    a[i] = a[j]
    a[j] = tmp
  }
  return a
}

function normChat(chatId) {
  return String(chatId || activeCtx.chatId || 'global').trim() || 'global'
}

function normCmd(commandName) {
  return String(commandName || activeCtx.command || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '') || 'default'
}

function setActiveContext(chatId, command) {
  activeCtx = {
    chatId: chatId ? String(chatId) : 'global',
    command: command ? String(command) : ''
  }
}

function getActiveContext() {
  return { ...activeCtx }
}

function clearActiveContext() {
  activeCtx = { chatId: 'global', command: '' }
}

function loadContent(commandName) {
  const cmd = normCmd(commandName)
  if (contentCache.has(cmd)) return contentCache.get(cmd)
  const file = path.join(CONTENT_DIR, `${cmd}.json`)
  if (!fs.existsSync(file)) return null
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.items) ? parsed.items : null)
    if (items && items.length) {
      contentCache.set(cmd, items)
      return items
    }
  } catch {}
  return null
}

/**
 * Pick one item from `items` for `(commandName, chatId)` with shuffle-bag + 10-item anti-repeat window.
 * @param {string} commandName
 * @param {string} chatId
 * @param {Array} items
 * @returns {*}
 */
function pick(commandName, chatId, items) {
  if (!Array.isArray(items) || items.length === 0) return undefined
  const n = items.length
  if (n === 1) return items[0]

  const cmd = normCmd(commandName)
  const chat = normChat(chatId)
  if (n < 11 && !warnedSmall.has(cmd)) {
    warnedSmall.add(cmd)
    console.warn(`[NOREPEAT] Warning: command "${cmd}" only has ${n} items (< 11); cannot enforce full 10-item gap.`)
  }

  const db = loadDb()
  const key = `${cmd}:${chat}`
  const maxRecent = Math.min(RECENT_WINDOW, n - 1)
  let entry = db.lists[key]

  if (!entry || typeof entry !== 'object' || entry.total !== n) {
    entry = {
      total: n,
      bag: shuffle(Array.from({ length: n }, (_, i) => i)),
      recent: [],
      lastUsed: Date.now()
    }
    db.lists[key] = entry
  }

  if (!Array.isArray(entry.recent)) entry.recent = []
  entry.recent = entry.recent.filter((i) => Number.isInteger(i) && i >= 0 && i < n).slice(-maxRecent)

  if (!Array.isArray(entry.bag) || entry.bag.length === 0) {
    entry.bag = shuffle(Array.from({ length: n }, (_, i) => i))
  } else {
    entry.bag = entry.bag.filter((i) => Number.isInteger(i) && i >= 0 && i < n)
    if (entry.bag.length === 0) {
      entry.bag = shuffle(Array.from({ length: n }, (_, i) => i))
    }
  }

  const recentSet = new Set(entry.recent)
  let pickPos = entry.bag.findIndex((idx) => !recentSet.has(idx))

  if (pickPos === -1) {
    // Current tail of bag only has items inside recent window; append a fresh shuffled bag without losing tail items
    const fresh = shuffle(Array.from({ length: n }, (_, i) => i))
    const merged = entry.bag.concat(fresh)
    const freshPos = merged.findIndex((idx) => !recentSet.has(idx))
    pickPos = freshPos !== -1 ? freshPos : 0
    entry.bag = merged
  }

  const chosen = entry.bag.splice(pickPos, 1)[0]
  entry.recent.push(chosen)
  if (entry.recent.length > maxRecent) entry.recent.shift()
  entry.lastUsed = Date.now()
  saveDb(db)
  return items[chosen]
}

function hashApiKey(val) {
  if (val == null) return ''
  if (typeof val === 'string' || typeof val === 'number') {
    const s = String(val).trim()
    return s.length <= 120 ? s : crypto.createHash('sha1').update(s).digest('hex')
  }
  const id = val.id || val.postID || val.url || val.media || val.image || val.link || val.title || val.text
  if (id) return hashApiKey(id)
  return crypto.createHash('sha1').update(JSON.stringify(val)).digest('hex')
}

/**
 * Call an online fetcher up to `maxRetries` retries (total 1 + maxRetries tries) to avoid repeating
 * the last 50 IDs/URLs/hashes seen in `chatId` for `commandName`.
 */
async function pickUniqueApi(commandName, chatId, fetcherFn, maxRetriesOrKeyFn = 3) {
  const maxRetries = typeof maxRetriesOrKeyFn === 'number' ? maxRetriesOrKeyFn : 3
  const getKeyFn = typeof maxRetriesOrKeyFn === 'function' ? maxRetriesOrKeyFn : null
  const cmd = normCmd(commandName)
  const chat = normChat(chatId)
  const db = loadDb()
  const key = `${cmd}:${chat}`
  const entry = db.apis[key] && typeof db.apis[key] === 'object'
    ? db.apis[key]
    : { recent: [], lastUsed: Date.now() }
  if (!Array.isArray(entry.recent)) entry.recent = []
  db.apis[key] = entry

  let lastResult = null
  let lastKey = ''
  const tries = Math.max(1, Number(maxRetries) + 1)

  for (let i = 0; i < tries; i++) {
    const res = await fetcherFn(i)
    if (res == null) continue
    const rawKey = getKeyFn ? getKeyFn(res) : res
    const k = hashApiKey(rawKey != null ? rawKey : res)
    lastResult = res
    lastKey = k
    if (!k || !entry.recent.includes(k)) {
      if (k) {
        entry.recent.push(k)
        if (entry.recent.length > API_RECENT_MAX) entry.recent = entry.recent.slice(-API_RECENT_MAX)
      }
      entry.lastUsed = Date.now()
      saveDb(db)
      return res
    }
  }

  if (lastResult != null && lastKey) {
    entry.recent.push(lastKey)
    if (entry.recent.length > API_RECENT_MAX) entry.recent = entry.recent.slice(-API_RECENT_MAX)
    entry.lastUsed = Date.now()
    saveDb(db)
  }
  return lastResult
}

function _resetCache() {
  dbCache = null
  dbPathCache = null
  contentCache.clear()
  warnedSmall.clear()
  activeCtx = { chatId: 'global', command: '' }
}

module.exports = {
  pick,
  pickUniqueApi,
  loadContent,
  setActiveContext,
  getActiveContext,
  clearActiveContext,
  _resetCache,
  RECENT_WINDOW,
  API_RECENT_MAX
}
