// cr: Abdul MD
// lib/apicommands.js — Dynamic command runner for ABDUL X TECH API & custom apistore endpoints.
'use strict'
const apistore = require('./apistore.js')
const abdulapi = require('./abdulapi.js')

const IMAGE_URL_TOOLS = new Set(['editfoto', 'sticker', 'removebg', 'ocr', 'readqr', 'imgtourl'])

function formatResultValue(val, depth = 0) {
  if (val === null || val === undefined) return ''
  if (typeof val !== 'object') return String(val)
  if (depth > 3) return JSON.stringify(val)
  const pad = '  '.repeat(depth)
  if (Array.isArray(val)) {
    return val.slice(0, 15).map((item, idx) => {
      if (item && typeof item === 'object') return `${pad}*${idx + 1}.*\n${formatResultValue(item, depth + 1)}`
      return `${pad}• ${item}`
    }).join('\n')
  }
  const lines = []
  for (const [k, v] of Object.entries(val)) {
    if (v === null || v === undefined || v === '') continue
    const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    if (typeof v === 'object') {
      lines.push(`${pad}*${label}:*\n${formatResultValue(v, depth + 1)}`)
    } else {
      lines.push(`${pad}*${label}:* ${v}`)
    }
  }
  return lines.join('\n')
}

function extractMediaFromResult(toolName, res) {
  if (!res || typeof res !== 'object') return null
  const isUrl = (u) => typeof u === 'string' && /^https?:\/\/\S+/i.test(u)

  // Video-first downloaders
  if (['ttdl', 'igdl', 'fbdl', 'twitterdl', 'capcut', 'pinterest-video', 'ytmp4', 'ytmp4v2'].includes(toolName)) {
    const vid = res.video || res.play || res.hd || res.sd || res.nowm || res.mp4 || (Array.isArray(res.videos) ? res.videos[0] : null) || (isUrl(res.url) && !/\.jpg|\.png|\.webp/i.test(res.url) ? res.url : null)
    if (isUrl(vid)) return { kind: 'video', url: vid, caption: res.title || res.caption || '' }
  }
  // Audio downloaders
  if (['ytmp3'].includes(toolName)) {
    const aud = res.audio || res.mp3 || res.url || res.link
    if (isUrl(aud)) return { kind: 'audio', url: aud, caption: res.title || '' }
  }
  // Image results
  if (['pinterest-photo', 'randommeme', 'txt2img'].includes(toolName)) {
    const img = res.image || res.url || res.img || (Array.isArray(res.images) ? res.images[0] : null)
    if (isUrl(img)) return { kind: 'image', url: img, caption: res.title || res.caption || '' }
  }
  return null
}

function filenameFromDisposition(contentType, toolName) {
  if (contentType.includes('vcard')) return `${toolName}.vcf`
  if (contentType.includes('zip')) return `${toolName}.zip`
  if (contentType.includes('pdf')) return `${toolName}.pdf`
  if (contentType.includes('mpeg') || contentType.includes('mp3')) return `${toolName}.mp3`
  if (contentType.includes('webp')) return `${toolName}.webp`
  if (contentType.includes('png')) return `${toolName}.png`
  if (contentType.includes('jpeg') || contentType.includes('jpg')) return `${toolName}.jpg`
  return `${toolName}.bin`
}

async function sendBinaryResponse(sock, from, msg, toolName, contentType, buffer, title = '') {
  if (contentType.includes('image/webp')) {
    return sock.sendMessage(from, { sticker: buffer }, { quoted: msg })
  }
  if (contentType.startsWith('image/')) {
    return sock.sendMessage(from, { image: buffer, caption: title ? `✨ *${title}*` : undefined }, { quoted: msg })
  }
  if (contentType.startsWith('audio/')) {
    return sock.sendMessage(from, { audio: buffer, mimetype: contentType || 'audio/mpeg', ptt: false }, { quoted: msg })
  }
  if (contentType.startsWith('video/')) {
    return sock.sendMessage(from, { video: buffer, caption: title ? `🎬 *${title}*` : undefined }, { quoted: msg })
  }
  return sock.sendMessage(from, {
    document: buffer,
    mimetype: contentType || 'application/octet-stream',
    fileName: filenameFromDisposition(contentType, toolName)
  }, { quoted: msg })
}

async function executeAbdulTool(tool, ctx) {
  const { sock, msg, from, text, prefix, command, reply } = ctx
  let utils = null
  let quotedText = ''
  try {
    utils = require('./utils.js')
    quotedText = utils.getQuotedText(msg)
  } catch {}

  const built = abdulapi.buildToolParams(tool, text, quotedText)
  const params = { ...built.params }
  let missing = built.missing
  let method = 'GET'
  let body = undefined

  // Auto-download WhatsApp media for media-capable API tools when URL is omitted
  if (tool.name === 'transcribe' && !params.url) {
    try {
      const media = await utils.getMedia(sock, msg, ['audioMessage', 'videoMessage', 'documentMessage'])
      if (media?.buffer?.length) {
        method = 'POST'
        body = {
          audioBase64: media.buffer.toString('base64'),
          mime: media.info?.mimetype || 'audio/ogg',
          lang: params.lang || 'auto'
        }
        missing = null
      }
    } catch {}
    if (!body && !params.url) missing = 'url (or reply to a voice/audio message)'
  } else if (IMAGE_URL_TOOLS.has(tool.name) && !params.url) {
    try {
      const media = await utils.getMedia(sock, msg, ['imageMessage', 'stickerMessage'])
      if (media?.buffer?.length) {
        const { uploadBuffer } = require('./upload.js')
        const upUrl = await uploadBuffer(media.buffer, `${tool.name}-${Date.now()}.jpg`)
        if (upUrl) {
          params.url = upUrl
          missing = null
        } else {
          return reply('❌ Tasveer upload nahi ho saki. URL ke sath try karein.')
        }
      }
    } catch {}
    if (!params.url) missing = 'url (or reply to an image)'
  } else if (tool.name === 'pdfsummary' && !params.url) {
    try {
      const media = await utils.getMedia(sock, msg, ['documentMessage'])
      if (media?.buffer?.length && /pdf/i.test(media.info?.mimetype || media.info?.fileName || '')) {
        const { uploadBuffer } = require('./upload.js')
        const upUrl = await uploadBuffer(media.buffer, `doc-${Date.now()}.pdf`)
        if (upUrl) {
          params.url = upUrl
          missing = null
        }
      }
    } catch {}
    if (!params.url) missing = 'pdf_url (or reply to a PDF document)'
  }

  if (missing) {
    const usage = `${prefix}${command} <${missing}>`
    return reply(`ℹ️ *${tool.title || tool.name}*\n${tool.desc ? `${tool.desc}\n` : ''}\n*Usage:* \`${usage}\``)
  }

  if (tool.unavailableReason) {
    return reply(`⚠️ *${tool.title || tool.name}* abhi available nahi hai (${tool.unavailableReason}).`)
  }

  const qs = method === 'GET' ? new URLSearchParams(params).toString() : ''
  const r = await abdulapi.fetchMeta(tool.name, {
    raw: true,
    method,
    body,
    query: qs,
    timeout: 60000,
    retries: 1
  })

  if (!r.ok) {
    const errMsg = r.data?.error || r.error || `HTTP ${r.status || 'network'}`
    return reply(`❌ *${tool.name} failed:* ${errMsg}`)
  }

  const ct = String(r.contentType || '').toLowerCase()
  if (ct && !ct.includes('application/json') && !ct.startsWith('text/plain')) {
    return sendBinaryResponse(sock, from, msg, tool.name, ct, r.buffer, tool.title)
  }

  if (ct.startsWith('text/plain') && !r.data) {
    const plain = r.buffer.toString('utf8').trim()
    return reply(plain.slice(0, 3800) || '(khali response)')
  }

  const json = r.data || (() => { try { return JSON.parse(r.buffer.toString('utf8')) } catch { return null } })()
  if (!json) {
    return reply(r.buffer.toString('utf8').slice(0, 3800) || '(khali response)')
  }

  const res = json.result !== undefined ? json.result : json
  const media = extractMediaFromResult(tool.name, res)
  if (media) {
    try {
      const mRes = await fetch(media.url, { signal: AbortSignal.timeout(45000) })
      if (mRes.ok) {
        const mBuf = Buffer.from(await mRes.arrayBuffer())
        const mType = String(mRes.headers.get('content-type') || '').toLowerCase()
        if (media.kind === 'video') return await sock.sendMessage(from, { video: mBuf, caption: media.caption || undefined }, { quoted: msg })
        if (media.kind === 'audio') return await sock.sendMessage(from, { audio: mBuf, mimetype: mType || 'audio/mpeg' }, { quoted: msg })
        if (media.kind === 'image') return await sock.sendMessage(from, { image: mBuf, caption: media.caption || undefined }, { quoted: msg })
      }
    } catch {}
  }

  const formatted = formatResultValue(res)
  const header = `🌐 *${tool.title || tool.name}*\n\n`
  return reply((header + (formatted || JSON.stringify(res, null, 2))).slice(0, 3800))
}

async function execute(name, query, { sock, msg, from, isOwner, reply }) {
  try {
    const r = await apistore.call(name, query, { allowPrivate: isOwner })
    if (r.kind === 'text') return reply(r.text)
    const content = r.kind === 'image' ? { image: r.buffer }
      : r.kind === 'video' ? { video: r.buffer }
      : r.kind === 'audio' ? { audio: r.buffer, mimetype: r.type }
      : { document: r.buffer, mimetype: r.type || 'application/octet-stream', fileName: `${name}.bin` }
    return await sock.sendMessage(from, content, { quoted: msg })
  } catch (e) {
    return reply('❌ ' + e.message)
  }
}

function isAbdulStoreEndpoint(e) {
  const base = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
  return !!(base && e && typeof e.url === 'string' && e.url.startsWith(`${base}/api/`))
}

function has(command) {
  const cmd = String(command || '').trim().toLowerCase()
  if (!cmd) return false
  if (abdulapi.isCommandsEnabled() && abdulapi.getToolDescriptor(cmd)) return true
  const name = apistore.normEndpointName(cmd)
  const e = name && apistore.getEndpoint(name)
  if (!e) return false
  if (isAbdulStoreEndpoint(e) && !abdulapi.isCommandsEnabled()) return false
  return true
}

function resolve(command) {
  const cmd = String(command || '').trim().toLowerCase()
  if (!cmd) return null

  // 1) Discovered ABDUL X TECH API tool (with smart parameter mapping & media handling)
  if (abdulapi.isCommandsEnabled()) {
    const tool = abdulapi.getToolDescriptor(cmd)
    if (tool) {
      const isPublic = process.env.ABDUL_API_PUBLIC !== '0'
      return {
        name: tool.name,
        command: [tool.name],
        category: 'abdulapi',
        owner: !isPublic,
        desc: tool.desc || `ABDUL X TECH API: ${tool.title || tool.name}`,
        run: async (ctx) => executeAbdulTool(tool, ctx)
      }
    }
  }

  // 2) Custom user/panel-added apistore endpoints
  const name = apistore.normEndpointName(cmd)
  const e = name && apistore.getEndpoint(name)
  if (!e) return null
  if (isAbdulStoreEndpoint(e) && !abdulapi.isCommandsEnabled()) return null
  return {
    name,
    command: [name],
    category: 'abdulapi',
    owner: !e.public,
    desc: `Custom API: ${name}`,
    run: async (ctx) => {
      let query = ctx.text
      if (!query) { try { query = require('./utils.js').getQuotedText(ctx.msg) } catch {} }
      if (!query && e.url.includes('{q}')) return ctx.reply(`Istemal: *${ctx.prefix}${name} <text>*`)
      return execute(name, query, ctx)
    }
  }
}

module.exports = { resolve, execute, has, executeAbdulTool, formatResultValue }
