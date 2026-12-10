// cr: Abdul MD
import { createRequire } from 'module'
const _nr = createRequire(import.meta.url)('../../../norepeat.js')
import { rbRun, rbRegister } from '../../lib/engine/plugins.js'

// ───────── logika feature (pehle wala mein lib/) ─────────
const feature = async ({ rbG, rbLib }) => {
  const handler = async (m, { text, participants }) => {
    if (!text) return m.reply('૮₍ ˶ᵔ ᵕ ᵔ˶ ₎ა Ask kaun hai kya? Misaal: *.siapakah jo sab se cute?*')
    let member = participants ? participants.map(u => u.id) : []
    let picked = member.length > 0 ? _nr.pick('siapakah', _nr.getActiveContext().chatId, _nr.loadContent('siapakah') || member) : m.sender
    const num = picked.replace(/[^0-9]/g, '')
    await m.reply(`╭─── ୨୧ KAUN HAI ୨୧ ───╮\n│ ૮₍˶ᵔ ᵕ ᵔ˶₎ა Guess karein kaun!\n╰─────────────────────╯\n\n୨ৎ Sawal: ${text}\n୨ৎ Jo sab se cocok: *@${num}* ૮₍ ˶ᵔ ᵕ ᵔ˶ ₎ა♡`, null, { mentions: [picked] })
  }
  handler.help = ['siapakah <pertanyaan>']
  handler.tags = ['fun']
  handler.command = ['siapakah']
  return handler
}

rbRegister("fun/siapakah", feature)

let handler = (m, ctx) => rbRun("fun/siapakah", m, ctx)

handler.command = ['siapakah']
handler.help = ["siapakah <pertanyaan>"]
handler.tags = ['fun']

export default handler
