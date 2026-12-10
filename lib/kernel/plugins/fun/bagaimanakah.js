// cr: Abdul MD
import { createRequire } from 'module'
const _nr = createRequire(import.meta.url)('../../../norepeat.js')
import { rbRun, rbRegister } from '../../lib/engine/plugins.js'

// ───────── logika feature (pehle wala mein lib/) ─────────
const feature = async ({ rbG, rbLib }) => {
  const handler = async (m, { text }) => {
    if (!text) return m.reply('૮₍ ˶ᵔ ᵕ ᵔ˶ ₎ა Ask bagaimanakah kya Sweet?')
    const answers = ['Jalani aja seperti air mengalir~', 'Mending sleep sirf pehle ( ˘͈ ᵕ ˘͈ )', 'Gas lagatar mat dein kendor!', 'Try karein bicarakan bilkul theek yaa ♡', 'Sabar, semua ada waktunya']
    const res = _nr.pick('bagaimanakah', _nr.getActiveContext().chatId, _nr.loadContent('bagaimanakah') || answers)
    await m.reply(`╭─── ୨୧ BAGAIMANAKAH ୨୧ ───╮\n│ ૮₍˶ᵔ ᵕ ᵔ˶₎ა Ask ${global.namebot}!\n╰─────────────────────────╯\n\n୨ৎ Sawal: ${text}\n୨ৎ Suggestion: *${res}*`)
  }
  handler.help = ['bagaimanakah <pertanyaan>']
  handler.tags = ['fun']
  handler.command = ['bagaimanakah']
  return handler
}

rbRegister("fun/bagaimanakah", feature)

let handler = (m, ctx) => rbRun("fun/bagaimanakah", m, ctx)

handler.command = ['bagaimanakah']
handler.help = ["bagaimanakah <pertanyaan>"]
handler.tags = ['fun']

export default handler
