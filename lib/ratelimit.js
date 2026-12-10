// cr: Abdul MD
// lib/ratelimit.js — Anti-ban per-user (8/30s) & per-group (25/30s) command rate limiter using rate-limiter-flexible
'use strict'

const { RateLimiterMemory } = require('rate-limiter-flexible')
const { userOf } = require('./utils')

const USER_POINTS = Math.max(1, Number(process.env.RL_USER_MAX || 8))
const GROUP_POINTS = Math.max(1, Number(process.env.RL_GROUP_MAX || 25))
const DURATION_SEC = Math.max(5, Number(process.env.RL_WINDOW_SEC || 30))

const userLimiter = new RateLimiterMemory({ points: USER_POINTS, duration: DURATION_SEC })
const groupLimiter = new RateLimiterMemory({ points: GROUP_POINTS, duration: DURATION_SEC })
const warnedUntil = new Map() // bucket -> epochMs when reset happens

async function check(sender, groupJid, isOwner = false) {
  if (isOwner) return { allowed: true, notify: false }
  const now = Date.now()
  const uid = userOf(sender) || String(sender || 'anon')

  try {
    await userLimiter.consume(uid, 1)
  } catch (rej) {
    const retrySec = Math.max(1, Math.ceil((rej?.msBeforeNext || DURATION_SEC * 1000) / 1000))
    const bucket = `u:${uid}`
    const alreadyWarned = (warnedUntil.get(bucket) || 0) > now
    if (!alreadyWarned) {
      warnedUntil.set(bucket, now + (rej?.msBeforeNext || DURATION_SEC * 1000))
      if (warnedUntil.size > 5000) warnedUntil.delete(warnedUntil.keys().next().value)
    }
    return { allowed: false, notify: !alreadyWarned, scope: 'user', retrySec }
  }

  if (groupJid && String(groupJid).endsWith('@g.us')) {
    try {
      await groupLimiter.consume(groupJid, 1)
    } catch (rej) {
      const retrySec = Math.max(1, Math.ceil((rej?.msBeforeNext || DURATION_SEC * 1000) / 1000))
      const bucket = `g:${groupJid}`
      const alreadyWarned = (warnedUntil.get(bucket) || 0) > now
      if (!alreadyWarned) {
        warnedUntil.set(bucket, now + (rej?.msBeforeNext || DURATION_SEC * 1000))
        if (warnedUntil.size > 5000) warnedUntil.delete(warnedUntil.keys().next().value)
      }
      return { allowed: false, notify: !alreadyWarned, scope: 'group', retrySec }
    }
  }

  return { allowed: true, notify: false }
}

module.exports = { check, userLimiter, groupLimiter, USER_POINTS, GROUP_POINTS, DURATION_SEC }
