// cr: Abdul MD
// lib/cmdstats.js — Track command usage + health metrics (success/fail + auto-disable after 10 fails/1h)
'use strict'
const { createStore } = require('./store')
const { userOf } = require('./utils')

const ONE_HOUR_MS = 60 * 60 * 1000
const AUTO_DISABLE_THRESHOLD = 10

const store = createStore('cmdstats', { total: 0, cmds: {}, users: {}, health: {} })
if (!store.data.health || typeof store.data.health !== 'object') store.data.health = {}

const normCmd = (c) => String(c || '').trim().toLowerCase()

function ensureHealth(cmd) {
  const k = normCmd(cmd)
  if (!k) return null
  const h = (store.data.health[k] ||= { ok: 0, fail: 0, failTimes: [], lastError: '', lastFailAt: 0, lastOkAt: 0, autoDisabled: false, disabledAt: 0 })
  if (!Array.isArray(h.failTimes)) h.failTimes = []
  return h
}

function pruneWindow(arr, now) {
  return arr.filter((t) => now - t < ONE_HOUR_MS)
}

function hit(command, sender) {
  const s = store.data
  const k = normCmd(command)
  if (!k) return
  s.total++
  s.cmds[k] = (s.cmds[k] || 0) + 1
  const uid = userOf(sender)
  if (uid) {
    const u = (s.users[uid] ||= { n: 0, cmds: {} })
    u.n++
    u.cmds[k] = (u.cmds[k] || 0) + 1
  }
  store.save()
}

function recordSuccess(command) {
  const h = ensureHealth(command)
  if (!h) return
  h.ok = (h.ok || 0) + 1
  h.lastOkAt = Date.now()
  store.save()
}

function recordFailure(command, errMsg) {
  const h = ensureHealth(command)
  if (!h) return { autoDisabled: false }
  const now = Date.now()
  h.fail = (h.fail || 0) + 1
  h.lastFailAt = now
  h.lastError = String(errMsg || 'Unknown error').slice(0, 240)
  h.failTimes = pruneWindow(h.failTimes, now)
  h.failTimes.push(now)

  let newlyDisabled = false
  if (h.failTimes.length >= AUTO_DISABLE_THRESHOLD && !h.autoDisabled) {
    h.autoDisabled = true
    h.disabledAt = now
    newlyDisabled = true
    try {
      const oa = require('./owneralerts')
      oa.sendAlert('cmd_autodisable_' + normCmd(command), `⚠️ *AUTO-DISABLED COMMAND*\n\nCommand *.${normCmd(command)}* ko 1 ghante mein ${AUTO_DISABLE_THRESHOLD} dafa fail hone par automatic disable kar diya gaya hai.\nLast error: ${h.lastError}\n/admin -> Commands se dubara enable kar sakte hain.`).catch(() => {})
    } catch {}
  }
  store.save()
  return { autoDisabled: !!h.autoDisabled, newlyDisabled, fails1h: h.failTimes.length }
}

function isAutoDisabled(command) {
  const k = normCmd(command)
  return !!(k && store.data.health?.[k]?.autoDisabled)
}

function enableCommand(command) {
  const k = normCmd(command)
  const h = store.data.health?.[k]
  if (!h) return false
  h.autoDisabled = false
  h.disabledAt = 0
  h.failTimes = []
  store.save()
  return true
}

function healthSummary(limit = 20) {
  const now = Date.now()
  const entries = Object.entries(store.data.health || {}).map(([cmd, h]) => {
    const recent = pruneWindow(Array.isArray(h.failTimes) ? h.failTimes : [], now)
    return {
      cmd,
      ok: h.ok || 0,
      fail: h.fail || 0,
      fails1h: recent.length,
      lastError: h.lastError || '',
      lastFailAt: h.lastFailAt || 0,
      autoDisabled: !!h.autoDisabled,
      disabledAt: h.disabledAt || 0
    }
  })
  const topFailing = entries
    .filter((e) => e.fail > 0 || e.autoDisabled)
    .sort((a, b) => (Number(b.autoDisabled) - Number(a.autoDisabled)) || (b.fails1h - a.fails1h) || (b.fail - a.fail))
    .slice(0, limit)
  const autoDisabled = entries.filter((e) => e.autoDisabled)
  return { topFailing, autoDisabled }
}

const topCmds = (n = 10) => Object.entries(store.data.cmds).sort((a, b) => b[1] - a[1]).slice(0, n)
const userStat = (sender) => store.data.users[userOf(sender)] || { n: 0, cmds: {} }
const total = () => store.data.total

module.exports = {
  hit,
  recordSuccess,
  recordFailure,
  isAutoDisabled,
  enableCommand,
  healthSummary,
  topCmds,
  userStat,
  total,
  AUTO_DISABLE_THRESHOLD,
  ONE_HOUR_MS
}
