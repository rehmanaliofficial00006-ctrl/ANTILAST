// cr: Abdul MD
const warns = require('../../lib/warns')
const { getTargets, isBot, userOf, getGroupInfo, resolveUserAliases } = require('../../lib/utils')

module.exports = {
  name: 'warn',
  command: ['warn', 'peringatan'],
  category: 'group',
  desc: 'Dein warning ke member (kick automatic mein limit warn)',
  usage: '@user [Reason]',
  admin: true,
  run: async ({ sock, msg, from, args, config, prefix, reply }) => {
    const rawTarget = getTargets(msg, args).find((j) => !isBot(sock, j))
    if (!rawTarget) return reply(`Tag ya reply member.\nMisaal: ${prefix}warn @user spam`)

    const resolved = await resolveUserAliases(sock, from, rawTarget)
    const targetAliases = resolved.ids.length ? resolved.ids : [rawTarget]
    const mentionJid = resolved.pnJid || resolved.lidJid || rawTarget
    const kickJid = resolved.groupParticipantJid || rawTarget

    const info = await getGroupInfo(sock, from, resolved.jids.length ? resolved.jids : rawTarget)
    if (info.isAdmin) return reply('Nahi sakta hai de raha hai warning ke sesama admin.')

    const reason = args.filter((a) => !a.startsWith('@') && !/^\d{8,15}$/.test(a)).join(' ')
    const limit = config.warnLimit ?? 3
    const count = warns.add(from, targetAliases, reason)
    const tag = `@${resolved.primaryId || userOf(rawTarget)}`

    if (count >= limit) {
      warns.clear(from, targetAliases)
      if (info.isBotAdmin) {
        await sock.sendMessage(from, { text: `${tag} mencapai ${limit} warning aur nikala gaya.`, mentions: [mentionJid] }, { quoted: msg })
        return sock.groupParticipantsUpdate(from, [kickJid], 'remove')
      }
      return sock.sendMessage(from, { text: `${tag} mencapai ${limit} warning, lekin bot nahi hai admin is liye nahi sakta hai removing.`, mentions: [mentionJid] }, { quoted: msg })
    }
    await sock.sendMessage(
      from,
      { text: `⚠️ ${tag} diya gaya warning ${count}/${limit}${reason ? `\nAlasan: ${reason}` : ''}`, mentions: [mentionJid] },
      { quoted: msg }
    )
  }
}
