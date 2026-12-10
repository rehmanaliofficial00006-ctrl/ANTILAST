// cr: Abdul MD
// Penjaga paigham: ban, AFK, antibadword, mute bot per group
const { createStore } = require('./store')
const { getGroup } = require('./groups')
const { getGroupInfo, getContextInfo, userOf, formatUptime, collectSenderCandidates, resolveUserAliases } = require('./utils')
const config = require('../config')
const warns = require('./warns')

const bans = createStore('bans', { users: {} })
const afkStore = createStore('afk', { users: {} })

// ---------- Ban ----------
const isBanned = (jid) => {
  const list = Array.isArray(jid) ? jid : [jid]
  return list.some((x) => !!x && !!bans.data.users[userOf(x)])
}
function ban(jid, reason) {
  bans.data.users[userOf(jid)] = { reason: reason || '-', time: Date.now() }
  bans.save()
}
function unban(jid) {
  const had = isBanned(jid)
  for (const x of (Array.isArray(jid) ? jid : [jid])) {
    if (x) delete bans.data.users[userOf(x)]
  }
  bans.save()
  return had
}
const banList = () => Object.entries(bans.data.users).map(([id, v]) => ({ id, ...v }))

// ---------- AFK ----------
function setAfk(jid, reason) {
  afkStore.data.users[userOf(jid)] = { reason: reason || '', since: Date.now() }
  afkStore.save()
}

async function handleAfk(sock, msg, { from, sender, senderCandidates, body, prefix }) {
  try {
    const users = afkStore.data.users
    if (!Object.keys(users).length) return
    const cands = Array.isArray(senderCandidates) && senderCandidates.length
      ? senderCandidates
      : collectSenderCandidates(msg, sender)
    const meAliases = await resolveUserAliases(sock, from, cands)
    const me = meAliases.primaryId || userOf(sender)
    const isAfkCmd = String(body || '').toLowerCase().startsWith(`${prefix}afk`)

    const myAfkIds = meAliases.ids.filter((id) => users[id])
    if (myAfkIds.length && !isAfkCmd) {
      const first = users[myAfkIds[0]]
      const secs = (Date.now() - first.since) / 1000
      for (const id of myAfkIds) delete users[id]
      afkStore.save()
      const mentionJid = meAliases.pnJid || meAliases.lidJid || sender
      await sock.sendMessage(
        from,
        { text: `👋 @${me} ho chuka nahi AFK dobara (AFK dauran ${formatUptime(secs)}).`, mentions: [mentionJid] },
        { quoted: msg }
      ).catch(() => {})
    }

    const ci = getContextInfo(msg) || {}
    const targetJids = [...new Set([
      ...(ci.mentionedJid || []),
      ...(ci.quotedMessage ? [ci.participantAlt, ci.participantPn, ci.participant].filter(Boolean) : [])
    ])]
    const notified = new Set()
    for (const targetJid of targetJids) {
      const tAliases = await resolveUserAliases(sock, from, targetJid)
      if (tAliases.ids.some((id) => meAliases.ids.includes(id))) continue
      const afkId = tAliases.ids.find((id) => users[id])
      if (!afkId || notified.has(afkId)) continue
      notified.add(afkId)
      const a = users[afkId]
      const displayId = tAliases.primaryId || afkId
      const mentionJid = tAliases.pnJid || tAliases.lidJid || targetJid
      await sock.sendMessage(
        from,
        {
          text: `💤 @${displayId} ho raha AFK${a.reason ? `: ${a.reason}` : ''}\nSejak ${formatUptime((Date.now() - a.since) / 1000)} lalu.`,
          mentions: [mentionJid]
        },
        { quoted: msg }
      ).catch(() => {})
    }
  } catch (err) {
    console.log('[AFK]', err.message)
  }
}

// ---------- Antibadword ----------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

async function handleBadWord(sock, msg, { from, sender, senderCandidates, body, isOwner }) {
  const g = getGroup(from)
  if (!g.badword || !g.badwords?.length || !body || isOwner) return false

  const hit = g.badwords.find((w) => new RegExp(`(^|[^a-z0-9])${esc(w)}([^a-z0-9]|$)`, 'i').test(body))
  if (!hit) return false

  const cands = Array.isArray(senderCandidates) && senderCandidates.length
    ? senderCandidates
    : collectSenderCandidates(msg, sender)
  const info = await getGroupInfo(sock, from, cands)
  if (info.isAdmin || !info.isBotAdmin) return false

  await sock.sendMessage(from, { delete: msg.key }).catch(() => {})
  const resolved = await resolveUserAliases(sock, from, cands)
  const warnTarget = resolved.ids.length ? resolved.ids : [sender]
  const mentionJid = resolved.pnJid || resolved.lidJid || sender
  const kickJid = resolved.groupParticipantJid || info.participant?.id || info.participant?.jid || sender
  const limit = config.warnLimit ?? 3
  const count = warns.add(from, warnTarget, 'Word terlarang')
  const tag = `@${resolved.primaryId || userOf(sender)}`

  if (count >= limit) {
    warns.clear(from, warnTarget)
    await sock.sendMessage(from, { text: `${tag} nikala gaya kyunke melanggar qawaneen Word ${limit}x.`, mentions: [mentionJid] }).catch(() => {})
    await sock.groupParticipantsUpdate(from, [kickJid], 'remove').catch(() => {})
  } else {
    await sock.sendMessage(from, {
      text: `⚠️ ${tag}, jaga ucapanmu! Warning ${count}/${limit}.`,
      mentions: [mentionJid]
    }).catch(() => {})
  }
  return true
}

// ---------- Mute bot per group ----------
// true agar command ye zaroori hai diabaikan (group mein-mute & Sender nahi hai admin)
async function isMutedFor(sock, { from, sender, senderCandidates, command }) {
  if (!getGroup(from).muted) return false
  if (['botmute', 'mutebot'].includes(command)) return false
  try {
    const target = Array.isArray(senderCandidates) && senderCandidates.length ? senderCandidates : sender
    return !(await getGroupInfo(sock, from, target)).isAdmin
  } catch {
    return false
  }
}

module.exports = { isBanned, ban, unban, banList, setAfk, handleAfk, handleBadWord, isMutedFor }
