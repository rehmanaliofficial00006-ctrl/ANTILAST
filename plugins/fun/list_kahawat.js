// cr: Abdul MD
// 100% Working Offline Command — Abdul MD Roman Urdu Edition
'use strict'

const norepeat = require('../../lib/norepeat')

module.exports = {
  name: 'list_kahawat',
  command: ["kahawat"],
  category: 'fun',
  emoji: '📜',
  desc: "Purani aur mazedar Urdu Kahawatein",
  usage: "",
  run: async ({ args, text, prefix, reply, sender, msg }) => {
    try {
      const arr = ["Naach na jaane aangan tedha.", "Jiski lathi uski bhains.", "Aam ke aam guthliyon ke daam.", "Bandar kya jaane adrak ka swad.", "Chor ki daadhi mein tinka.", "Doodh ka jala chhaachh bhi phoonk kar peeta hai.", "Ek anar sau bimar.", "Ghar ki murgi daal barabar."]
      const list = norepeat.loadContent('list_kahawat') || arr
      const pick = norepeat.pick('list_kahawat', norepeat.getActiveContext().chatId, list)
      return reply(`╭───「 📜 *KAHAWAT* 」\n│ ${pick}\n╰────────────────────`)
    } catch (err) {
      return reply('❌ Error: ' + (err.message || 'Kuch ghalat ho gaya, dobara koshish karein.'))
    }
  }
}
