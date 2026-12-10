// cr: Abdul MD
// lib/didyoumean.js — Suggest top 3 closest commands using installed 'similarity' package
'use strict'

const similarity = require('similarity')

function suggest(inputCmd, pluginMapOrList, max = 3, minScore = 0.4) {
  const q = String(inputCmd || '').trim().toLowerCase()
  if (!q || !pluginMapOrList) return []

  const byPrimary = new Map()
  const addCandidate = (trigger, primaryName) => {
    const t = String(trigger || '').trim().toLowerCase()
    const p = String(primaryName || t).trim().toLowerCase()
    if (!t || t === q) return
    const score = Number(similarity(q, t)) || 0
    if (score < minScore) return
    const prev = byPrimary.get(p)
    if (!prev || score > prev.score) {
      byPrimary.set(p, { cmd: p, score })
    }
  }

  if (pluginMapOrList instanceof Map) {
    for (const [k, plugin] of pluginMapOrList.entries()) {
      const primary = [].concat(plugin?.command || k)[0] || k
      addCandidate(k, primary)
    }
  } else if (Array.isArray(pluginMapOrList)) {
    for (const item of pluginMapOrList) {
      if (typeof item === 'string') addCandidate(item, item)
      else if (item && item.command) {
        const cmds = [].concat(item.command)
        for (const c of cmds) addCandidate(c, cmds[0])
      }
    }
  }

  return [...byPrimary.values()]
    .sort((a, b) => (b.score - a.score) || a.cmd.localeCompare(b.cmd))
    .slice(0, max)
    .map((x) => x.cmd)
}

module.exports = { suggest }
