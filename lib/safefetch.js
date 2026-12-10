// cr: Abdul MD
// lib/safefetch.js — Shared timeout + 1-retry + provider-fallback helper for external scraper APIs & FULLMDAPI
'use strict'

const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'

function clampTimeout(ms) {
  const n = Number(ms)
  if (!Number.isFinite(n) || n <= 0) return 20000
  return Math.max(15000, Math.min(30000, Math.round(n)))
}

function isRetryableStatus(status) {
  return status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function safeFetch(url, options = {}) {
  const {
    timeout = 20000,
    retries = 1,
    headers = {},
    method = 'GET',
    body,
    ...rest
  } = options

  const timeoutMs = clampTimeout(timeout)
  const reqHeaders = { 'User-Agent': DEFAULT_UA, ...headers }

  // Forward ABDUL_API_KEY if calling our configured FULLMDAPI base
  const abdulBase = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
  const abdulKey = String(process.env.ABDUL_API_KEY || '').trim()
  if (abdulBase && abdulKey && String(url).startsWith(abdulBase) && !reqHeaders['x-api-key']) {
    reqHeaders['x-api-key'] = abdulKey
  }

  let lastErr = null
  const attempts = Math.max(1, Number(retries) + 1)
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        ...rest,
        method,
        headers: reqHeaders,
        body,
        signal: AbortSignal.timeout(timeoutMs)
      })
      if (isRetryableStatus(res.status) && i < attempts - 1) {
        await res.arrayBuffer().catch(() => {})
        await sleep(350)
        continue
      }
      return res
    } catch (err) {
      lastErr = err
      if (i < attempts - 1) {
        await sleep(350)
        continue
      }
    }
  }
  throw lastErr || new Error('Network request failed')
}

async function fetchJson(url, options = {}) {
  const res = await safeFetch(url, {
    ...options,
    headers: { Accept: 'application/json, text/plain, */*', ...(options.headers || {}) }
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`HTTP ${res.status}: invalid JSON response`)
  }
  if (!res.ok) {
    const msg = json?.error || json?.message || `HTTP ${res.status}`
    throw new Error(msg)
  }
  return json
}

async function fetchBuffer(url, options = {}) {
  const res = await safeFetch(url, options)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const ab = await res.arrayBuffer()
  return {
    buffer: Buffer.from(ab),
    contentType: String(res.headers.get('content-type') || 'application/octet-stream'),
    status: res.status
  }
}

async function fetchFromProviders(providers = [], options = {}) {
  const {
    timeout = 20000,
    retries = 1,
    validate = (d) => d && d.status !== false,
    abdulEndpoint = '',
    abdulQuery = ''
  } = options

  const errors = []

  if (abdulEndpoint && process.env.ABDUL_API_URL) {
    try {
      const abdulapi = require('./abdulapi.js')
      const r = await abdulapi.fetchMeta(abdulEndpoint, { timeout: clampTimeout(timeout), query: abdulQuery })
      if (r.ok && r.data && validate(r.data)) {
        return { data: r.data, provider: 'abdulapi', url: abdulEndpoint }
      }
      if (r.data?.error) errors.push(`abdulapi: ${r.data.error}`)
    } catch (e) {
      errors.push(`abdulapi: ${e.message}`)
    }
  }

  for (const item of providers) {
    const name = typeof item === 'object' && item?.name ? item.name : (typeof item === 'string' ? (() => { try { return new URL(item).hostname } catch { return 'provider' } })() : 'custom')
    try {
      let data
      if (typeof item === 'function') {
        data = await item({ safeFetch, fetchJson, fetchBuffer, timeout: clampTimeout(timeout) })
      } else {
        const u = typeof item === 'string' ? item : item?.url
        if (!u) continue
        data = await fetchJson(u, { timeout, retries, headers: item?.headers })
        if (typeof item?.extract === 'function') data = item.extract(data)
      }
      if (validate(data)) {
        return { data, provider: name, url: typeof item === 'string' ? item : item?.url || '' }
      }
      errors.push(`${name}: invalid/empty response`)
    } catch (e) {
      errors.push(`${name}: ${e.message}`)
    }
  }

  throw new Error(errors.length ? errors.join(' | ') : 'All providers failed')
}

async function askAbdulAI(prompt, { endpoint = 'gpt', system = '', model = '', timeout = 25000 } = {}) {
  if (!String(process.env.ABDUL_API_URL || '').trim()) return null
  try {
    const abdulapi = require('./abdulapi.js')
    const params = new URLSearchParams()
    params.set('text', String(prompt || ''))
    if (system) params.set('system', system)
    if (model) params.set('model', model)
    const r = await abdulapi.fetchMeta(endpoint, {
      timeout: clampTimeout(timeout),
      query: params.toString()
    })
    if (!r.ok || !r.data) return null
    const res = r.data.result ?? r.data.data ?? r.data
    const ans = typeof res === 'string' ? res : (res?.answer || res?.text || res?.result || '')
    return String(ans || '').trim() || null
  } catch {
    return null
  }
}

async function askAIWithFallback(prompt, { system = '', model = '', timeout = 25000, maxTokens = 800 } = {}) {
  const fromApi = await askAbdulAI(prompt, { endpoint: 'aichat', system, model, timeout })
  if (fromApi) return { ok: true, text: fromApi, provider: 'abdulapi' }

  const splitKeys = (raw) => String(raw || '').split(/[,\r\n]+/).map((s) => s.trim()).filter(Boolean)
  const tMs = clampTimeout(timeout)

  for (const gemKey of splitKeys(process.env.GEMINI_API_KEY)) {
    try {
      const m = model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
      const r = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(gemKey)}`,
        {
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          contents: [{ parts: [{ text: String(prompt || '') }] }],
          generationConfig: { maxOutputTokens: maxTokens }
        },
        { timeout: tMs }
      )
      const txt = (r.data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
      if (txt) return { ok: true, text: txt, provider: 'gemini' }
    } catch {}
  }

  for (const groqKey of splitKeys(process.env.GROQ_API_KEY)) {
    try {
      const m = model || process.env.GROQ_MODEL || process.env.GPT_MODEL || 'llama-3.3-70b-versatile'
      const messages = system ? [{ role: 'system', content: system }, { role: 'user', content: String(prompt || '') }] : [{ role: 'user', content: String(prompt || '') }]
      const r = await axios.post(
        'https://api.groq.com/openai/v1/chat/completions',
        { model: m, messages, max_tokens: maxTokens },
        { headers: { Authorization: 'Bearer ' + groqKey }, timeout: tMs }
      )
      const txt = String(r.data?.choices?.[0]?.message?.content || '').trim()
      if (txt) return { ok: true, text: txt, provider: 'groq' }
    } catch {}
  }

  for (const orKey of splitKeys(process.env.OPENROUTER_API_KEY)) {
    try {
      const m = model || process.env.OPENROUTER_MODEL || 'openrouter/auto'
      const messages = system ? [{ role: 'system', content: system }, { role: 'user', content: String(prompt || '') }] : [{ role: 'user', content: String(prompt || '') }]
      const r = await axios.post(
        'https://openrouter.ai/api/v1/chat/completions',
        { model: m, messages, max_tokens: maxTokens },
        { headers: { Authorization: 'Bearer ' + orKey }, timeout: tMs }
      )
      const txt = String(r.data?.choices?.[0]?.message?.content || '').trim()
      if (txt) return { ok: true, text: txt, provider: 'openrouter' }
    } catch {}
  }

  return { ok: false, text: '', provider: '' }
}

module.exports = {
  DEFAULT_UA,
  clampTimeout,
  safeFetch,
  fetchJson,
  fetchBuffer,
  fetchFromProviders,
  askAbdulAI,
  askAIWithFallback
}
