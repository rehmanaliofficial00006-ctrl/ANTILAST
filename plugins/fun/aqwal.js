// cr: Abdul MD
'use strict'
const _nr = require('../../lib/norepeat')
const QUOTES = [
  'Kamyabi ka raaz musalsal mehnat aur sabar mein chhupa hai.',
  'Chhotay qadam rozana uthana, baray iradon se behtar hai jo kabhi shuru na hon.',
  'Jo shakhs apna waqt qadr karta hai, waqt us ki qadr karta hai.',
  'Mushkilat aap ko todne nahi, balkay mazboot banane aati hain.',
  'Ilm wo daulat hai jo baantne se kam nahi hoti, balkay barhti hai.'
]
module.exports = {
  name: 'aqwal',
  command: ['aqwal', 'motivation', 'quote'],
  category: 'fun',
  emoji: '💡',
  desc: 'Dil ko chhoo lene wale Aqwal-e-Zareen',
  usage: '',
  run: async ({ reply }) => {
    const q = _nr.pick('aqwal', _nr.getActiveContext().chatId, _nr.loadContent('aqwal') || QUOTES)
    return reply(`╭───「 💡 *AQWAL-E-ZAREEN* 」\n│\n│ _"${q}"_\n│\n╰──────────────────────────`)
  }
}
