// cr: Abdul MD
// lib/channelctx.js — WhatsApp Channel settings store, View Channel button & Forwarded-from-channel contextInfo
'use strict'

const fs = require('fs')
const { resolveDataPath, writeJsonSync } = require('./atomic')

const FILE = resolveDataPath('channel-settings.json')
const LINK_RE = /^https:\/\/whatsapp\.com\/channel\/([A-Za-z0-9_-]{8,80})\/?$/i
const JID_RE = /^\d{6,25}@newsletter$/

let cache = null

function seedDefault() {
  const link = String(global.saluran || '').trim()
  const jid = String(global.channel || '').trim()
  const name = String(global.channeln || global.botname || 'Abdul MD').trim().slice(0, 60)
  const channels = []
  if (LINK_RE.test(link) && JID_RE.test(jid) && name) {
    channels.push({ id: 'ch_1', name, link: link.replace(/\/+$/, ''), jid })
  }
  return {
    channels,
    defaultId: channels[0]?.id || '',
    showMenuButton: channels.length > 0,
    showForwardLabel: channels.length > 0,
    forwardScope: 'menu' // 'menu' | 'all'
  }
}

function load() {
  if (cache) return cache
  try {
    if (fs.existsSync(FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'))
      if (parsed && typeof parsed === 'object') {
        cache = {
          channels: Array.isArray(parsed.channels) ? parsed.channels : [],
          defaultId: String(parsed.defaultId || ''),
          showMenuButton: parsed.showMenuButton !== false,
          showForwardLabel: parsed.showForwardLabel !== false,
          forwardScope: parsed.forwardScope === 'all' ? 'all' : 'menu'
        }
        return cache
      }
    }
  } catch {}
  cache = seedDefault()
  try { writeJsonSync(FILE, cache, 2) } catch {}
  return cache
}

function save(data) {
  cache = data
  writeJsonSync(FILE, cache, 2)
  return cache
}

function validateChannel({ name, link, jid }) {
  const n = String(name || '').trim()
  const l = String(link || '').trim().replace(/\/+$/, '')
  const j = String(jid || '').trim()
  if (!n || n.length > 60) return { ok: false, error: 'Channel name 1 se 60 characters ke darmiyan hona chahiye.' }
  if (!LINK_RE.test(l)) return { ok: false, error: 'Channel link https://whatsapp.com/channel/<code> format mein hona chahiye.' }
  if (!JID_RE.test(j)) return { ok: false, error: 'Newsletter JID digits@newsletter (e.g. 120363xxxx@newsletter) hona chahiye.' }
  return { ok: true, clean: { name: n, link: l, jid: j } }
}

function getSettings() {
  return load()
}

function getDefaultChannel() {
  const s = load()
  if (!s.channels.length) return null
  return s.channels.find((c) => c.id === s.defaultId) || s.channels[0]
}

function addChannel(entry) {
  const v = validateChannel(entry)
  if (!v.ok) return v
  const s = load()
  const id = 'ch_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
  const item = { id, ...v.clean }
  s.channels.push(item)
  if (!s.defaultId) s.defaultId = id
  save(s)
  return { ok: true, channel: item, settings: s }
}

function updateChannel(id, entry) {
  const s = load()
  const idx = s.channels.findIndex((c) => c.id === id)
  if (idx < 0) return { ok: false, error: 'Channel nahi mila.' }
  const v = validateChannel(entry)
  if (!v.ok) return v
  s.channels[idx] = { id, ...v.clean }
  save(s)
  return { ok: true, channel: s.channels[idx], settings: s }
}

function deleteChannel(id) {
  const s = load()
  const idx = s.channels.findIndex((c) => c.id === id)
  if (idx < 0) return { ok: false, error: 'Channel nahi mila.' }
  s.channels.splice(idx, 1)
  if (s.defaultId === id) s.defaultId = s.channels[0]?.id || ''
  save(s)
  return { ok: true, settings: s }
}

function setDefaultChannel(id) {
  const s = load()
  const hit = s.channels.find((c) => c.id === id)
  if (!hit) return { ok: false, error: 'Channel nahi mila.' }
  s.defaultId = id
  save(s)
  return { ok: true, settings: s }
}

function setToggles({ showMenuButton, showForwardLabel, forwardScope } = {}) {
  const s = load()
  if (typeof showMenuButton === 'boolean') s.showMenuButton = showMenuButton
  if (typeof showForwardLabel === 'boolean') s.showForwardLabel = showForwardLabel
  if (forwardScope === 'menu' || forwardScope === 'all') s.forwardScope = forwardScope
  save(s)
  return { ok: true, settings: s }
}

function channelContext(extra = {}, { isMenu = false } = {}) {
  const s = load()
  const def = getDefaultChannel()
  if (!s.showForwardLabel || !def) return extra
  if (!isMenu && s.forwardScope !== 'all') return extra
  return {
    ...extra,
    forwardingScore: 1,
    isForwarded: true,
    forwardedNewsletterMessageInfo: {
      newsletterJid: def.jid,
      newsletterName: def.name,
      serverMessageId: -1
    }
  }
}

async function resolveJidFromLink(sock, link) {
  const m = String(link || '').trim().match(LINK_RE)
  if (!m) return { ok: false, error: 'Valid https://whatsapp.com/channel/<code> link darj karein.' }
  if (!sock || typeof sock.newsletterMetadata !== 'function') {
    return { ok: false, error: 'WhatsApp socket connected nahi hai ya newsletterMetadata available nahi.' }
  }
  try {
    const md = await sock.newsletterMetadata('invite', m[1])
    if (!md?.id) return { ok: false, error: 'Channel JID resolve nahi ho saka.' }
    const name = String(md.name?.text || md.thread_metadata?.name?.text || md.name || '').trim()
    return { ok: true, jid: md.id, name }
  } catch (e) {
    return { ok: false, error: e?.message || 'Newsletter lookup fail ho gaya.' }
  }
}

module.exports = {
  FILE,
  validateChannel,
  getSettings,
  getDefaultChannel,
  addChannel,
  updateChannel,
  deleteChannel,
  setDefaultChannel,
  setToggles,
  channelContext,
  resolveJidFromLink,
  _resetCache: () => { cache = null }
}
