// cr: Abdul MD
const { downloadMediaMessage, normalizeMessageContent } = require('@whiskeysockets/baileys')
const pino = require('pino')

const logger = pino({ level: 'silent' })

const userOf = (jid) => String(jid || '').split('@')[0].split(':')[0]
const sameUser = (a, b) => !!a && !!b && userOf(a) === userOf(b)

function isBot(sock, jid) {
  return sameUser(jid, sock.user?.id) || sameUser(jid, sock.user?.lid)
}

function formatUptime(sec) {
  sec = Math.floor(sec)
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return [d && `${d} Day`, h && `${h} jam`, m && `${m} minute`, `${s} second`]
    .filter(Boolean)
    .join(' ')
}

function collectSenderCandidates(msg, primary) {
  const k = msg?.key || {}
  return [...new Set([
    primary,
    k.participantAlt,
    k.participantPn,
    k.participant,
    k.senderPn,
    msg?.participant,
    k.remoteJidAlt
  ].filter(Boolean))]
}

async function expandWithLidMapping(lidMapping, jids) {
  const out = [...jids]
  if (!lidMapping) return out
  for (const j of jids) {
    const s = String(j || '')
    if (!s) continue
    try {
      if (s.endsWith('@lid') && typeof lidMapping.getPNForLID === 'function') {
        const pn = await lidMapping.getPNForLID(s)
        if (pn && !out.includes(pn)) out.push(pn)
      } else if (s.endsWith('@s.whatsapp.net') && typeof lidMapping.getLIDForPN === 'function') {
        const lid = await lidMapping.getLIDForPN(s)
        if (lid && !out.includes(lid)) out.push(lid)
      }
    } catch {}
  }
  return out
}

function participantMatches(p, cand) {
  if (!p || !cand) return false
  return [p.id, p.jid, p.lid, p.phoneNumber, p.phone_number, p.pn].some((x) => x && sameUser(x, cand))
}

async function resolveUserAliases(sock, groupJid, jidOrList) {
  const base = (Array.isArray(jidOrList) ? jidOrList : [jidOrList]).filter(Boolean)
  const lidMapping = sock?.signalRepository?.lidMapping
  const jidSet = new Set(await expandWithLidMapping(lidMapping, base))

  let matchedParticipant = null
  if (groupJid && String(groupJid).endsWith('@g.us')) {
    try {
      const meta = await require('./speedcache.js').getGroupMetadata(sock, groupJid)
      const participants = Array.isArray(meta?.participants) ? meta.participants : []
      for (const p of participants) {
        const hit = [...jidSet].some((c) => participantMatches(p, c))
        if (hit) {
          matchedParticipant = p
          for (const field of [p.id, p.jid, p.lid, p.phoneNumber, p.phone_number, p.pn]) {
            if (field) jidSet.add(field)
          }
          break
        }
      }
    } catch {}
  }

  const jids = [...jidSet]
  const pnJid = jids.find((j) => String(j).endsWith('@s.whatsapp.net')) || null
  const lidJid = jids.find((j) => String(j).endsWith('@lid')) || null
  const ids = [...new Set(jids.map(userOf).filter(Boolean))]
  const groupParticipantJid = matchedParticipant?.id || matchedParticipant?.jid || pnJid || jids[0] || ''
  const primaryId = userOf(pnJid || jids[0] || '')

  return { ids, jids, pnJid, lidJid, groupParticipantJid, primaryId, participant: matchedParticipant }
}

async function getGroupInfo(sock, from, sender) {
  let metadata = null
  try {
    metadata = await require('./speedcache.js').getGroupMetadata(sock, from)
  } catch {}
  const participants = Array.isArray(metadata?.participants) ? metadata.participants : []
  const safeMeta = metadata || { id: from, subject: '', participants }
  const lidMapping = sock?.signalRepository?.lidMapping

  const find = async (input) => {
    const rawList = (Array.isArray(input) ? input : [input]).filter(Boolean)
    if (!rawList.length) return undefined
    const expanded = await expandWithLidMapping(lidMapping, rawList)
    for (const id of expanded) {
      const hit = participants.find((p) => participantMatches(p, id))
      if (hit) return hit
    }
    return undefined
  }

  const me = await find([sock?.user?.id, sock?.user?.lid])
  const user = await find(sender)
  return {
    metadata: safeMeta,
    isAdmin: !!user?.admin,
    isBotAdmin: !!me?.admin,
    participant: user || null,
    botParticipant: me || null
  }
}

function getContextInfo(msg) {
  const m = normalizeMessageContent(msg.message)
  if (!m) return undefined
  const type = Object.keys(m)[0]
  return m[type]?.contextInfo
}

// Text se paigham jo di-reply
function getQuotedText(msg) {
  const q = normalizeMessageContent(getContextInfo(msg)?.quotedMessage)
  return (
    q?.conversation ||
    q?.extendedTextMessage?.text ||
    q?.imageMessage?.caption ||
    q?.videoMessage?.caption ||
    ''
  )
}

// Lein target se mention, reply, ya number mein argumen
function getTargets(msg, args = []) {
  const ci = getContextInfo(msg) || {}
  const set = new Set(ci.mentionedJid || [])
  if (ci.quotedMessage) {
    const qSender = ci.participantAlt || ci.participantPn || ci.participant
    if (qSender) set.add(qSender)
  }
  for (const a of args) {
    if (a.startsWith('@')) continue
    const n = a.replace(/[^0-9]/g, '')
    if (n.length >= 8 && n.length <= 15) set.add(`${n}@s.whatsapp.net`)
  }
  return [...set]
}

// Lein media se paigham wo khud ya se paigham jo mein-reply
async function getMedia(sock, msg, types) {
  const content = normalizeMessageContent(msg.message)
  let type = types.find((t) => content?.[t])
  let target = msg
  let info = type ? content[type] : null

  if (!type) {
    const ci = getContextInfo(msg)
    const quoted = normalizeMessageContent(ci?.quotedMessage)
    type = types.find((t) => quoted?.[t])
    if (!type) return null
    info = quoted[type]
    target = {
      key: {
        remoteJid: msg.key.remoteJid,
        id: ci.stanzaId,
        participant: ci.participant
      },
      message: ci.quotedMessage
    }
  }

  const buffer = await downloadMediaMessage(
    target,
    'buffer',
    {},
    { logger, reuploadRequest: sock.updateMediaMessage }
  )
  return { type, info, buffer }
}

module.exports = {
  userOf,
  sameUser,
  isBot,
  formatUptime,
  collectSenderCandidates,
  resolveUserAliases,
  getGroupInfo,
  getContextInfo,
  getQuotedText,
  getTargets,
  getMedia
}
