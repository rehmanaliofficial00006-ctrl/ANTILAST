// cr: Abdul MD
// lib/voiceai.js — Voice-Note AI (Auto-Transcribe Urdu/English/Hindi/Arabic + AI Voice-Note Reply)
'use strict'

const axios = require('axios')
const { downloadContentFromMessage, normalizeMessageContent } = require('@whiskeysockets/baileys')
const jstore = require('./jstore.js')
const config = require('../config.js')

const st = jstore.open('voiceai', {
  globalDm: false,
  replyAsVoice: true,
  sendTranscript: true,
  lang: 'auto',
  chats: {}
})

function ensureSchema() {
  if (typeof st.data.globalDm !== 'boolean') st.data.globalDm = false
  if (typeof st.data.replyAsVoice !== 'boolean') st.data.replyAsVoice = true
  if (typeof st.data.sendTranscript !== 'boolean') st.data.sendTranscript = true
  if (typeof st.data.lang !== 'string' || !st.data.lang) st.data.lang = 'auto'
  if (!st.data.chats || typeof st.data.chats !== 'object') st.data.chats = {}
}
ensureSchema()

const inFlight = new Set()
const lastAt = new Map()
const MAX_AUDIO_BYTES = 10 * 1024 * 1024

function unwrapAudio(msg) {
  const content = normalizeMessageContent(msg?.message) || msg?.message || {}
  if (content.audioMessage) return content.audioMessage
  const quoted = content.extendedTextMessage?.contextInfo?.quotedMessage
  if (quoted) {
    const qNorm = normalizeMessageContent(quoted) || quoted
    if (qNorm.audioMessage) return qNorm.audioMessage
  }
  return null
}

function getDirectAudio(msg) {
  const content = normalizeMessageContent(msg?.message) || msg?.message || {}
  return content.audioMessage || null
}

async function downloadAudioBuffer(audioMsg) {
  const stream = await downloadContentFromMessage(audioMsg, 'audio')
  const chunks = []
  let size = 0
  for await (const chunk of stream) {
    size += chunk.length
    if (size > MAX_AUDIO_BYTES) throw new Error('Voice note 10 MB se bara hai.')
    chunks.push(chunk)
  }
  const buf = Buffer.concat(chunks)
  if (!buf.length) throw new Error('Audio download khali aaya.')
  return buf
}

function detectTtsLang(text) {
  const s = String(text || '')
  if (/[\u0600-\u06FF]/.test(s)) {
    return /[ٹڈڑںےہگچپژ]/.test(s) ? 'ur' : 'ar'
  }
  if (/[\u0900-\u097F]/.test(s)) return 'hi'
  if (/\b(kya|hai|hain|nahi|nhi|bhai|yaar|acha|theek|kaise|karo|mein|aap|shukriya|salam|bohot|zaroor)\b/i.test(s)) return 'ur'
  return 'en'
}

// 3-Tier Transcription: 1) ABDUL X TECH API POST /api/transcribe -> 2) Direct Groq Whisper -> 3) Direct Gemini Audio
async function transcribeBuffer(buf, mime = 'audio/ogg', lang = 'auto') {
  const cleanMime = String(mime || 'audio/ogg').split(';')[0].trim().toLowerCase() || 'audio/ogg'
  const errors = []

  const apiBase = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
  const apiKey = String(process.env.ABDUL_API_KEY || '').trim()
  if (apiBase && apiKey) {
    try {
      const r = await axios.post(
        `${apiBase}/api/transcribe`,
        { audioBase64: buf.toString('base64'), mime: cleanMime, lang: lang || 'auto' },
        { headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' }, timeout: 45000 }
      )
      const res = r.data?.result || r.data
      if (r.data?.status !== false && res?.text) {
        return {
          text: String(res.text).trim(),
          language: String(res.language || 'auto'),
          provider: `abdulapi:${res.provider || 'whisper'}`
        }
      }
      errors.push('abdulapi: empty text')
    } catch (e) {
      errors.push('abdulapi: ' + (e.response?.data?.error || e.message))
    }
  }

  const groqKey = String(process.env.GROQ_API_KEY || '').split(/[\r\n,]+/)[0]?.trim()
  if (groqKey) {
    try {
      const fd = new FormData()
      fd.append('file', new Blob([buf], { type: cleanMime }), 'voice.ogg')
      fd.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo')
      fd.append('response_format', 'verbose_json')
      if (lang && lang !== 'auto') fd.append('language', String(lang).split('-')[0])
      const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + groqKey },
        body: fd,
        signal: AbortSignal.timeout(40000)
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok && d.text) {
        return { text: String(d.text).trim(), language: String(d.language || 'auto'), provider: 'groq' }
      }
      errors.push('groq: ' + (d?.error?.message || `HTTP ${r.status}`))
    } catch (e) {
      errors.push('groq: ' + e.message)
    }
  }

  const gemKey = String(process.env.GEMINI_API_KEY || '').split(/[\r\n,]+/)[0]?.trim()
  if (gemKey) {
    try {
      const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
      const r = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(gemKey)}`,
        {
          contents: [{
            parts: [
              { text: 'Transcribe this voice note verbatim in its spoken language (Urdu, English, Hindi, or Arabic). Return ONLY the transcribed text.' },
              { inline_data: { mime_type: cleanMime, data: buf.toString('base64') } }
            ]
          }]
        },
        { timeout: 45000 }
      )
      const txt = (r.data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
      if (txt) return { text: txt, language: 'auto', provider: 'gemini' }
      errors.push('gemini: empty')
    } catch (e) {
      errors.push('gemini: ' + (e.response?.data?.error?.message || e.message))
    }
  }

  throw new Error('Transcription fail ho gayi: ' + (errors.join(' | ') || 'GROQ_API_KEY ya ABDUL_API_URL set karein'))
}

async function generateVoiceAiAnswer(transcript, language, pushName = '') {
  const botName = global.botname || config.botName || 'Abdul MD'
  const system = `You are ${botName}, a warm, concise WhatsApp voice assistant. Reply naturally in the same language as the user's voice note (${language || 'same language as user'}; Urdu, Roman Urdu, English, Hindi, or Arabic). Keep replies clear, helpful, and under 45 words so they sound natural when spoken aloud. No markdown symbols like ** or ##.`
  const prompt = pushName ? `${pushName} said: ${transcript}` : transcript

  const apiBase = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
  const apiKey = String(process.env.ABDUL_API_KEY || '').trim()
  if (apiBase && apiKey) {
    try {
      const r = await axios.get(`${apiBase}/api/aichat`, {
        params: { text: prompt, system },
        headers: { 'x-api-key': apiKey },
        timeout: 30000
      })
      const ans = r.data?.result || r.data?.answer
      if (typeof ans === 'string' && ans.trim()) return ans.trim().replace(/[*_`#]/g, '')
    } catch {}
  }

  const groqKey = String(process.env.GROQ_API_KEY || '').split(/[\r\n,]+/)[0]?.trim()
  if (groqKey) {
    try {
      const r = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        { model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile', messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] },
        { headers: { Authorization: 'Bearer ' + groqKey }, timeout: 25000 }
      )
      const ans = r.data?.choices?.[0]?.message?.content
      if (ans && ans.trim()) return ans.trim().replace(/[*_`#]/g, '')
    } catch {}
  }

  const gemKey = String(process.env.GEMINI_API_KEY || '').split(/[\r\n,]+/)[0]?.trim()
  if (gemKey) {
    try {
      const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
      const r = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(gemKey)}`,
        { systemInstruction: { parts: [{ text: system }] }, contents: [{ parts: [{ text: prompt }] }] },
        { timeout: 25000 }
      )
      const ans = (r.data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
      if (ans) return ans.replace(/[*_`#]/g, '')
    } catch {}
  }

  throw new Error('AI reply generate nahi ho saki (API key configure karein).')
}

async function synthesizeVoiceBuffer(text, langHint = '') {
  const cleanTxt = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 600)
  if (!cleanTxt) throw new Error('Empty TTS text')
  const lang = (langHint && /^[a-z]{2}$/i.test(langHint)) ? langHint.toLowerCase() : detectTtsLang(cleanTxt)

  const apiBase = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
  const apiKey = String(process.env.ABDUL_API_KEY || '').trim()
  if (apiBase && apiKey) {
    try {
      const r = await axios.get(`${apiBase}/api/tts`, {
        params: { text: cleanTxt, lang },
        headers: { 'x-api-key': apiKey },
        responseType: 'arraybuffer',
        timeout: 25000
      })
      const ct = String(r.headers['content-type'] || '')
      if (ct.includes('audio') && r.data?.byteLength > 200) {
        return { buffer: Buffer.from(r.data), mimetype: 'audio/mpeg' }
      }
    } catch {}
  }

  const parts = []
  let line = ''
  for (const w of cleanTxt.split(/\s+/)) {
    if (line && (line + ' ' + w).length > 175) { parts.push(line); line = w }
    else line = line ? line + ' ' + w : w
  }
  if (line) parts.push(line)
  const bufs = []
  for (const p of parts) {
    const r = await axios.get('https://translate.google.com/translate_tts', {
      params: { ie: 'UTF-8', q: p, tl: lang, client: 'tw-ob' },
      responseType: 'arraybuffer',
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://translate.google.com/' },
      timeout: 15000
    })
    bufs.push(Buffer.from(r.data))
  }
  return { buffer: Buffer.concat(bufs), mimetype: 'audio/mpeg' }
}

function isEnabledForChat(from, isGroup) {
  ensureSchema()
  const c = st.data.chats[from]
  if (c && typeof c.enabled === 'boolean') return c.enabled
  return !isGroup && !!st.data.globalDm
}

function shouldReplyAsVoice(from) {
  ensureSchema()
  const c = st.data.chats[from]
  if (c && typeof c.replyAsVoice === 'boolean') return c.replyAsVoice
  return st.data.replyAsVoice !== false
}

async function transcribeMessage(msg, lang = 'auto') {
  const audioMsg = unwrapAudio(msg)
  if (!audioMsg) throw new Error('Kisi voice note ya audio par reply karein.')
  const buf = await downloadAudioBuffer(audioMsg)
  return transcribeBuffer(buf, audioMsg.mimetype || 'audio/ogg', lang)
}

async function handleVoiceMessage(sock, msg, { from, sender, isGroup, pushName } = {}) {
  try {
    if (!from || msg.key?.fromMe) return false
    const audioMsg = getDirectAudio(msg)
    if (!audioMsg) return false
    if (!isEnabledForChat(from, isGroup)) return false
    if (Number(audioMsg.seconds || 0) > 180) return false

    const now = Date.now()
    if (inFlight.has(from) || (now - (lastAt.get(from) || 0) < 4000)) return false
    inFlight.add(from)
    lastAt.set(from, now)

    try {
      const rawSend = (typeof sock.__rawSend === 'function') ? sock.__rawSend : sock.sendMessage.bind(sock)
      const buf = await downloadAudioBuffer(audioMsg)
      const tr = await transcribeBuffer(buf, audioMsg.mimetype || 'audio/ogg', st.data.lang || 'auto')
      if (!tr.text) return false

      try {
        require('./humanchat.js').observeMessage({
          from, sender, pushName: pushName || '', body: tr.text, isGroup, fromMe: false, id: msg.key?.id, timestamp: Date.now()
        })
      } catch {}
      try {
        require('./miniinbox.js').recordMessage(sock, msg, { from, sender, pushName, isGroup, fromMe: false, body: `🎙️ [Voice] ${tr.text}` })
      } catch {}

      const answer = await generateVoiceAiAnswer(tr.text, tr.language, pushName)
      const asVoice = shouldReplyAsVoice(from)

      if (st.data.sendTranscript) {
        await rawSend(from, { text: `🎙️ *Heard (${tr.language}):* _${tr.text}_` }, { quoted: msg }).catch(() => {})
      }

      if (asVoice) {
        try { await sock.sendPresenceUpdate('recording', from) } catch {}
        const tts = await synthesizeVoiceBuffer(answer)
        await rawSend(from, { audio: tts.buffer, mimetype: tts.mimetype, ptt: true }, { quoted: msg })
        try { await sock.sendPresenceUpdate('paused', from) } catch {}
      } else {
        await rawSend(from, { text: answer }, { quoted: msg })
      }
      return true
    } finally {
      inFlight.delete(from)
    }
  } catch (e) {
    console.log('[VOICE-AI]', e.message)
    return false
  }
}

function setChat(from, patch = {}) {
  ensureSchema()
  const cur = st.data.chats[from] || {}
  if (typeof patch.enabled === 'boolean') cur.enabled = patch.enabled
  if (typeof patch.replyAsVoice === 'boolean') cur.replyAsVoice = patch.replyAsVoice
  st.data.chats[from] = cur
  st.save()
  return cur
}

function updateConfig(patch = {}) {
  ensureSchema()
  if (typeof patch.globalDm === 'boolean') st.data.globalDm = patch.globalDm
  if (typeof patch.replyAsVoice === 'boolean') st.data.replyAsVoice = patch.replyAsVoice
  if (typeof patch.sendTranscript === 'boolean') st.data.sendTranscript = patch.sendTranscript
  if (typeof patch.lang === 'string' && patch.lang.trim()) st.data.lang = patch.lang.trim().slice(0, 12)
  st.save()
  return getStatus()
}

function getStatus(from = '') {
  ensureSchema()
  const chatCfg = from ? (st.data.chats[from] || null) : null
  const enabledChats = Object.entries(st.data.chats).filter(([, v]) => v && v.enabled).length
  return {
    globalDm: st.data.globalDm,
    replyAsVoice: st.data.replyAsVoice,
    sendTranscript: st.data.sendTranscript,
    lang: st.data.lang,
    enabledChats,
    chatEnabled: from ? isEnabledForChat(from, from.endsWith('@g.us')) : null,
    chatReplyAsVoice: from ? shouldReplyAsVoice(from) : null,
    chatCfg
  }
}

module.exports = {
  handleVoiceMessage,
  transcribeMessage,
  transcribeBuffer,
  synthesizeVoiceBuffer,
  setChat,
  updateConfig,
  getStatus,
  isEnabledForChat,
  shouldReplyAsVoice
}
