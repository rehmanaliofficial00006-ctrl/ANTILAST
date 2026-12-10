// cr: Abdul MD
/**
 * © Kureza MD — Abdul MD V1
 * Created by Kureza
 */

let handler = async (m, { KUREZA, isCreator, example, Reply, text }) => {
if (!isCreator) return Reply(global.mess.owner)
if (!m.quoted && !text && !(m.mentionedJid && m.mentionedJid[0])) return Reply(example("@tag/nomornya"))
const mem = m.mentionedJid?.[0] ? m.mentionedJid[0] : m.quoted ? m.quoted.sender : text ? text.replace(/[^0-9]/g, "") + "@s.whatsapp.net" : ""
if (!mem || mem === "@s.whatsapp.net") return Reply(example("@tag/nomornya"))
if (typeof KUREZA?.updateBlockStatus !== 'function') return Reply("⚠️ Fitur unblock abhi available nahi hai.")
try {
await KUREZA.updateBlockStatus(mem, "unblock");
await KUREZA.sendMessage(m.chat, {text: `Kamyab open kar raha hai memblokiran @${mem.split('@')[0]}`, mentions: [mem]}, {quoted: m})
} catch (e) {
return Reply(`❌ Unblock karne mein nakami: ${e?.message || e}`)
}
}

handler.command = ["unblock", "unblok"]

module.exports = handler
