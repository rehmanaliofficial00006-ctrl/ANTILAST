// cr: Abdul MD
// plugins/ai/voiceai.js — .voiceai (on/off/voice/text/transcript/global) & .transcribe / .stt
'use strict'
const voiceai = require('../../lib/voiceai.js')

module.exports = {
  name: 'voiceai',
  command: ['voiceai', 'vai', 'transcribe', 'stt', 'voicetext'],
  category: 'ai',
  desc: 'Voice-Note AI (Urdu/English/Hindi/Arabic transcribe + AI voice reply toggle)',
  run: async ({ sock, msg, from, args, command, isOwner, prefix, reply }) => {
    if (['transcribe', 'stt', 'voicetext'].includes(command)) {
      const lang = (args[0] || 'auto').toLowerCase()
      await reply('🎙️ Voice note transcribe ho rahi hai...')
      try {
        const res = await voiceai.transcribeMessage(msg, lang)
        await reply(`🎙️ *Voice Transcript* (${res.language} · ${res.provider})\n\n${res.text}`)
      } catch (e) {
        await reply(`❌ ${e.message}`)
      }
      return
    }

    const sub = String(args[0] || 'status').toLowerCase()
    const val = String(args[1] || '').toLowerCase()

    if (sub === 'on') {
      voiceai.setChat(from, { enabled: true })
      const mode = voiceai.shouldReplyAsVoice(from) ? 'Voice Note 🎙️' : 'Text 💬'
      return reply(`✅ *Voice-Note AI ON* ho gaya is chat ke liye!\n• Reply Mode: *${mode}*\n• Switch mode: *${prefix}voiceai voice* ya *${prefix}voiceai text*\n• Band karne ke liye: *${prefix}voiceai off*`)
    }
    if (sub === 'off') {
      voiceai.setChat(from, { enabled: false })
      return reply('🛑 *Voice-Note AI OFF* kar diya gaya is chat ke liye.')
    }
    if (sub === 'voice' || sub === 'ptt') {
      voiceai.setChat(from, { enabled: true, replyAsVoice: true })
      return reply('🎙️ *Voice-Note AI Reply Mode: VOICE NOTE*\nAb bot aapke voice notes ka jawab voice note mein dega!')
    }
    if (sub === 'text') {
      voiceai.setChat(from, { enabled: true, replyAsVoice: false })
      return reply('💬 *Voice-Note AI Reply Mode: TEXT*\nAb bot aapke voice notes sun kar text reply dega.')
    }
    if (sub === 'transcript') {
      if (!isOwner) return reply('🔒 Sirf owner transcript setting tabdeel kar sakta hai.')
      const on = val !== 'off' && val !== '0'
      voiceai.updateConfig({ sendTranscript: on })
      return reply(`📝 Transcript preview ab *${on ? 'ON' : 'OFF'}* hai.`)
    }
    if (sub === 'global') {
      if (!isOwner) return reply('🔒 Sirf owner global Voice-Note AI toggle kar sakta hai.')
      const on = val === 'on' || val === '1'
      voiceai.updateConfig({ globalDm: on })
      return reply(`🌐 Global DM Voice-Note AI ab *${on ? 'ON' : 'OFF'}* hai.`)
    }

    const s = voiceai.getStatus(from)
    return reply(
      `╭─「 🎙️ *VOICE-NOTE AI* 」\n` +
      `│ • Is Chat par: *${s.chatEnabled ? 'ON ✅' : 'OFF ❌'}*\n` +
      `│ • Reply Mode: *${s.chatReplyAsVoice ? 'Voice Note 🎙️' : 'Text 💬'}*\n` +
      `│ • Transcript Caption: *${s.sendTranscript ? 'ON' : 'OFF'}*\n` +
      `│ • Global DM Auto: *${s.globalDm ? 'ON' : 'OFF'}*\n` +
      `│\n` +
      `│ *Commands:*\n` +
      `│ • ${prefix}voiceai on / off\n` +
      `│ • ${prefix}voiceai voice / text\n` +
      `│ • ${prefix}transcribe (reply to voice note)\n` +
      `╰─ Urdu · English · Hindi · Arabic`
    )
  }
}
