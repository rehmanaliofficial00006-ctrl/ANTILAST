// cr: Abdul MD
// lib/owneralerts.js — Owner WhatsApp alerts (reconnect, crash restart, FULLMDAPI health 3x fail, cmd auto-disable)
// Rate-limited to max 1 alert per type every 10 minutes.
'use strict'

const fs = require('fs')
const config = require('../config.js')
const { resolveDbPath, writeJsonSync } = require('./atomic.js')

const COOLDOWN_MS = 10 * 60 * 1000
const STATE_FILE = resolveDbPath('owneralerts-state.json')
const lastSent = new Map() // type -> timestamp
let activeSock = null
let disconnectedOnce = false
let apiFailCount = 0
let healthTimer = null

function ownerJid() {
  const num = String(config.OWNER_NUMBER || process.env.OWNER_NUMBER || '').replace(/\D/g, '')
  return num ? `${num}@s.whatsapp.net` : ''
}

function readCrashFlag() {
  try {
    if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  } catch {}
  return {}
}

function recordCrashRestart(errMsg) {
  try {
    writeJsonSync(STATE_FILE, { crashedAt: Date.now(), reason: String(errMsg || 'Unexpected crash').slice(0, 200) })
  } catch {}
}

function clearCrashFlag() {
  try { if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE) } catch {}
}

function registerSocket(sock) {
  if (sock) activeSock = sock
}

function noteDisconnect(reason = '') {
  disconnectedOnce = true
  void reason
}

async function sendAlert(type, message, sockOverride) {
  const now = Date.now()
  const key = String(type || 'general')
  const prev = lastSent.get(key) || 0
  if (now - prev < COOLDOWN_MS) return { sent: false, skipped: 'cooldown' }

  const sock = sockOverride || activeSock || global.sock
  const jid = ownerJid()
  if (!sock || typeof sock.sendMessage !== 'function' || !jid) {
    return { sent: false, skipped: 'offline' }
  }

  try {
    lastSent.set(key, now)
    await sock.sendMessage(jid, { text: String(message || '').slice(0, 2000) })
    return { sent: true }
  } catch (e) {
    return { sent: false, error: e?.message || String(e) }
  }
}

async function checkOnOpen(sock) {
  registerSocket(sock)
  if (disconnectedOnce) {
    disconnectedOnce = false
    await sendAlert('reconnect', `🔄 *BOT RECONNECTED*\n\n${config.botName || 'Abdul MD'} disconnect ke baad wapas online ho gaya hai (${new Date().toISOString()}).`, sock)
  }
  const crash = readCrashFlag()
  if (crash && crash.crashedAt) {
    clearCrashFlag()
    await sendAlert('crash_restart', `🚨 *CRASH RESTART ALERT*\n\nBot crash ke baad dubara start hua hai.\nReason: ${crash.reason || 'Unknown'}\nTime: ${new Date(crash.crashedAt).toISOString()}`, sock)
  }
}

async function probeApiHealth() {
  const base = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
  if (!base) return { ok: true, skipped: true }
  try {
    const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(10000) })
    if (r.ok) {
      apiFailCount = 0
      return { ok: true }
    }
    apiFailCount++
  } catch {
    apiFailCount++
  }
  if (apiFailCount >= 3) {
    await sendAlert('api_health_down', `⚠️ *FULLMDAPI HEALTH ALERT*\n\nPrivate API (${base}/health) lagataar ${apiFailCount} dafa fail ho chuka hai. Server ya network check karein.`)
  }
  return { ok: false, failCount: apiFailCount }
}

function startHealthMonitor(intervalMs = 60_000) {
  if (healthTimer) return
  healthTimer = setInterval(() => { probeApiHealth().catch(() => {}) }, intervalMs)
  if (healthTimer.unref) healthTimer.unref()
}

module.exports = {
  COOLDOWN_MS,
  registerSocket,
  noteDisconnect,
  sendAlert,
  checkOnOpen,
  recordCrashRestart,
  probeApiHealth,
  startHealthMonitor,
  _resetForTest: () => { lastSent.clear(); disconnectedOnce = false; apiFailCount = 0; clearCrashFlag() }
}
