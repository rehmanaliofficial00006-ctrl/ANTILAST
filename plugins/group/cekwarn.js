// cr: Abdul MD
const warns = require('../../lib/warns')
const { getTargets, userOf, resolveUserAliases } = require('../../lib/utils')

module.exports = {
  name: 'cekwarn',
  command: ['cekwarn', 'listwarn'],
  category: 'group',
  desc: 'Dekhein warning member (khali = aap)',
  usage: '[@user]',
  group: true,
  run: async ({ sock, msg, from, sender, args, config }) => {
    const rawTarget = getTargets(msg, args)[0] || sender
    const resolved = await resolveUserAliases(sock, from, rawTarget)
    const targetAliases = resolved.ids.length ? resolved.ids : [rawTarget]
    const mentionJid = resolved.pnJid || resolved.lidJid || rawTarget
    const list = warns.list(from, targetAliases)
    const limit = config.warnLimit ?? 3
    const text = list.length
      ? [`*Warning @${resolved.primaryId || userOf(rawTarget)}* (${list.length}/${limit})`, '', ...list.map((w, i) => `${i + 1}. ${w.reason}`)].join('\n')
      : `@${resolved.primaryId || userOf(rawTarget)} nahi ke paas hai warning.`
    await sock.sendMessage(from, { text, mentions: [mentionJid] }, { quoted: msg })
  }
}
