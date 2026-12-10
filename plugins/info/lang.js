// cr: Abdul MD
// plugins/info/lang.js — Per-user language switch (.lang ur / .lang en), default Roman Urdu
'use strict'

const { getUserLang, setUserLang } = require('../../lib/i18n.js')

module.exports = {
  name: 'lang',
  command: ['lang', 'language', 'zaban'],
  category: 'info',
  desc: 'Zaban change karein (.lang ur | .lang en)',
  usage: '<ur|en>',
  run: async ({ sender, args, prefix, reply }) => {
    const p = prefix || '.'
    const sub = String(args[0] || '').trim().toLowerCase()
    if (!sub) {
      const cur = getUserLang(sender)
      return reply(`🌐 Mojooda zaban: *${cur === 'en' ? 'English (en)' : 'Roman Urdu (ur)'}*\nUse: *${p}lang ur* ya *${p}lang en*`)
    }
    if (!['ur', 'en'].includes(sub)) {
      return reply(`❌ Sirf *ur* (Roman Urdu) ya *en* (English) available hain.\nMisaal: *${p}lang en*`)
    }
    setUserLang(sender, sub)
    if (sub === 'en') {
      return reply('✅ Language set to *English (en)*. Bot replies for you will now be translated to English when needed.')
    }
    return reply('✅ Zaban *Roman Urdu (ur)* set kar di gayi hai (default).')
  }
}
