// cr: Abdul MD
const warns = require('../../lib/warns')
const { getTargets, userOf, resolveUserAliases } = require('../../lib/utils')

module.exports = {
  name: 'unwarn',
  command: ['unwarn', 'resetwarn'],
  category: 'group',
  desc: 'Kam karein 1 warn (resetwarn = delete karein sab)',
  usage: '@user',
  admin: true,
  run: async ({ msg, from, args, command, prefix, reply, sock }) => {
    const rawTarget = getTargets(msg, args)[0]
    if (!rawTarget) return reply(`Tag ya reply member.\nMisaal: ${prefix}${command} @user`)
    const resolved = await resolveUserAliases(sock, from, rawTarget)
    const targetAliases = resolved.ids.length ? resolved.ids : [rawTarget]
    const mentionJid = resolved.pnJid || resolved.lidJid || rawTarget
    const tag = `@${resolved.primaryId || userOf(rawTarget)}`

    if (command === 'resetwarn') {
      warns.clear(from, targetAliases)
      return sock.sendMessage(from, { text: `Sab warning ${tag} delete kiya gaya.`, mentions: [mentionJid] }, { quoted: msg })
    }
    if (!warns.list(from, targetAliases).length) return reply('Member ye nahi ke paas hai warning.')
    const left = warns.remove(from, targetAliases)
    await sock.sendMessage(from, { text: `Warning ${tag} kam kiya gaya. Remaining: ${left}.`, mentions: [mentionJid] }, { quoted: msg })
  }
}
