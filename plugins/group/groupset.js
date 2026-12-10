// cr: Abdul MD
// plugins/group/groupset.js — Admin command to enable/disable game, ai, downloader, sticker categories per group
'use strict'

const { getCategoryStates, setCategoryEnabled, GROUP_SET_CATS } = require('../../lib/groups.js')

module.exports = {
  name: 'groupset',
  command: ['groupset', 'gcset', 'setgc'],
  category: 'group',
  desc: 'Group mein games, ai, downloader ya sticker category ON/OFF karein',
  usage: '<game|ai|downloader|sticker> <on|off>',
  admin: true,
  group: true,
  run: async ({ from, args, prefix, reply }) => {
    const p = prefix || '.'
    const cat = String(args[0] || '').toLowerCase()
    const mode = String(args[1] || '').toLowerCase()

    if (!cat) {
      const states = getCategoryStates(from)
      const lines = GROUP_SET_CATS.map((c) => `▸ *${c}* : ${states[c] ? '✅ ON' : '⛔ OFF'}`)
      return reply([
        '⚙️ *GROUP CATEGORY SETTINGS*',
        '',
        ...lines,
        '',
        `Use: *${p}groupset <category> on|off*`,
        `Categories: ${GROUP_SET_CATS.join(', ')}`
      ].join('\n'))
    }

    if (!GROUP_SET_CATS.includes(cat)) {
      return reply(`❌ Valid categories: *${GROUP_SET_CATS.join(', ')}*`)
    }
    if (!['on', 'off'].includes(mode)) {
      const states = getCategoryStates(from)
      return reply(`*${cat}* abhi *${states[cat] ? 'ON' : 'OFF'}* hai.\nUse: *${p}groupset ${cat} on* ya *${p}groupset ${cat} off*`)
    }

    setCategoryEnabled(from, cat, mode === 'on')
    return reply(`✅ Is group mein *${cat}* commands *${mode === 'on' ? 'ON' : 'OFF'}* kar diye gaye hain.`)
  }
}
