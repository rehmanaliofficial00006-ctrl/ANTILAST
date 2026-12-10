// cr: Abdul MD
// group/anti-unadmin — ek file: metadata + code feature (gabungan se engine2/plugins/group/anti-unadmin.js)
const __hm = require("../../lib/adapter/e2.js")
const __vdir = require('path').join(__dirname, "../../lib/ext/plugins/group").split('\\').join('/')
module.exports = __hm.module("group/anti-unadmin", async function () {
  const __dirname = __vdir, __filename = __vdir + '/anti-unadmin.js'
  const __hmExports = {};
  // plugins/anti-unadmin.mjs
  /*
 📌 Name Feature: Anti Unadmin GC
 🏷️ Type : Plugin ESM
 🛡️ Real Detection
 🛡️ Anti Bot Out
 🛡️ Anti Galat Target
 🛡️ Support ON / OFF
 */
  
  let handler = m => m
  
  handler.before = async function (m, { conn }) {
    try {
      if (!m.isGroup) return true
  
      // Check karein kya feature on
      let chat = global.db?.data?.chats?.[m.chat]
      if (!chat?.antiunadmin) return true
  
      if (!m.messageStubType) return true
  
      // Event DEMOTE
      const DEMOTE = 30
      if (m.messageStubType !== DEMOTE) return true
  
      let meta = await conn.groupMetadata(m.chat)
  
      const { sameUser, isBot } = require('../../lib/utils.js')
      let pelaku = m.key?.participantAlt || m.key?.participantPn || m.participant
      let korban = m.messageStubParameters?.[0]
  
      if (!pelaku || !korban) return true
  
      // Guard
      if (isBot(conn, pelaku)) return true
      if (sameUser(pelaku, korban)) return true
      if (sameUser(pelaku, meta.owner)) return true
      if (sameUser(korban, meta.owner)) return true
  
      // Make sure karein pelaku abhi bhi admin
      const cands = [pelaku, m.key?.participant, m.participant].filter(Boolean)
      let pelakuData = meta.participants.find(
        p => cands.some((c) => [p.id, p.jid, p.lid, p.phoneNumber, p.pn].some((x) => x && sameUser(x, c)))
      )
  
      if (!pelakuData?.admin) return true
  
      try {
        // Return karein admin Victim
        await conn.groupParticipantsUpdate(
          m.chat,
          [korban],
          'promote'
        )
  
        await new Promise(resolve => setTimeout(resolve, 800))
  
        // Demote pelaku
        await conn.groupParticipantsUpdate(
          m.chat,
          [pelaku],
          'demote'
        )
  
        await new Promise(resolve => setTimeout(resolve, 800))
  
        // Kick pelaku
        await conn.groupParticipantsUpdate(
          m.chat,
          [pelaku],
          'remove'
        )
  
        // Notification
        await conn.sendMessage(m.chat, {
          text:
            `🚨 *ANTI UNADMIN On!*\n\n` +
            `👤 Pelaku: @${pelaku.split('@')[0]}\n` +
            `🎯 Victim: @${korban.split('@')[0]}\n\n` +
            `✅ Admin Victim returned\n` +
            `❌ Pelaku nikala gaya`,
          mentions: [pelaku, korban]
        })
  
      } catch (e) {
        console.log('[ANTI UNADMIN] Execution Error:', e)
  
        // Fallback: Min return karein admin Victim
        try {
          await conn.groupParticipantsUpdate(
            m.chat,
            [korban],
            'promote'
          )
        } catch {}
      }
  
    } catch (e) {
      console.log('[ANTI UNADMIN] Error:', e)
    }
  
    return true
  }
  
  const __hmDefault = handler
  Object.defineProperty(__hmExports, "default", { enumerable: true, get: () => __hmDefault });
  return __hmExports
})
