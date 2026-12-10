// cr: Abdul MD
// 100% Working Offline Command — Abdul MD Roman Urdu Edition
'use strict'

const norepeat = require('../../lib/norepeat')

module.exports = {
  name: 'list_magic8',
  command: ["magic8"],
  category: 'fun',
  emoji: '🎱',
  desc: "Magic 8-Ball se apna sawal poochein",
  usage: "",
  run: async ({ args, text, prefix, reply, sender, msg }) => {
    try {
      const arr = ["Bilkul haan! ✅", "Lagta to yahi hai 👍", "Haan, zaroor hoga! 🌟", "Abhi pakka nahi keh sakta 🤔", "Baad mein dobara poochein ⏳", "Mera khayal hai nahi ❌", "Bohat mushkil hai 😅", "100% yaqeenan! 🔥"]
      const list = norepeat.loadContent('list_magic8') || arr
      const pick = norepeat.pick('list_magic8', norepeat.getActiveContext().chatId, list)
      return reply(`╭───「 🎱 *MAGIC8* 」\n│ ${pick}\n╰────────────────────`)
    } catch (err) {
      return reply('❌ Error: ' + (err.message || 'Kuch ghalat ho gaya, dobara koshish karein.'))
    }
  }
}
