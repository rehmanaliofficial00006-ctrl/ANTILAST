// cr: Abdul MD
// Delete karein paigham contains link Group mein jo enabling antilink
const config = require('../config')
const { getGroup } = require('./groups')
const { getGroupInfo, userOf, collectSenderCandidates, resolveUserAliases } = require('./utils')

const WA_LINK = /chat\.whatsapp\.com\/[A-Za-z0-9]{8,}/i
const ANY_LINK = /(https?:\/\/|www\.)\S+|chat\.whatsapp\.com\/\S+/i

const warns = new Map() // `${group}:${number}` -> Amount violation (reset waqt bot restart)

// return true agar paigham ditindak (taake nahi processed dobara)
async function handleAntiLink(sock, msg, { from, sender, senderCandidates, body, isOwner }) {
  const mode = getGroup(from).antilink
  if (mode === 'off' || !body) return false
  if (!(mode === 'all' ? ANY_LINK : WA_LINK).test(body)) return false
  if (isOwner) return false

  const cands = Array.isArray(senderCandidates) && senderCandidates.length
    ? senderCandidates
    : collectSenderCandidates(msg, sender)

  const info = await getGroupInfo(sock, from, cands)
  if (info.isAdmin || !info.isBotAdmin) return false // admin freely; bot zaroori hai admin ke liye delete kar raha

  await sock.sendMessage(from, { delete: msg.key }).catch(() => {})

  const resolved = await resolveUserAliases(sock, from, cands)
  const canonicalId = resolved.primaryId || userOf(sender)
  const mentionJid = resolved.pnJid || resolved.lidJid || sender
  const kickJid = resolved.groupParticipantJid || info.participant?.id || info.participant?.jid || sender

  const maxWarn = config.antilink?.maxWarn ?? 3
  const key = `${from}:${canonicalId}`
  let count = warns.get(key) || 0
  for (const id of resolved.ids) {
    const k = `${from}:${id}`
    if (warns.has(k) && k !== key) {
      count = Math.max(count, warns.get(k))
      warns.delete(k)
    }
  }
  count += 1
  const tag = `@${canonicalId}`

  if (maxWarn > 0 && count >= maxWarn) {
    warns.delete(key)
    for (const id of resolved.ids) warns.delete(`${from}:${id}`)
    await sock.sendMessage(from, {
      text: `${tag} nikala gaya kyunke bhej raha link ${maxWarn}x.`,
      mentions: [mentionJid]
    }).catch(() => {})
    await sock.groupParticipantsUpdate(from, [kickJid], 'remove').catch(() => {})
  } else {
    warns.set(key, count)
    await sock.sendMessage(from, {
      text: `⚠️ ${tag}, forbidden bhej raha link Group mein ye!${maxWarn > 0 ? ` Warning ${count}/${maxWarn}.` : ''}`,
      mentions: [mentionJid]
    }).catch(() => {})
  }
  return true
}

module.exports = { handleAntiLink }
