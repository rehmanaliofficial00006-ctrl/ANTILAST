// cr: Abdul MD
// lib/haimiyamenu.js — Clean Sequenced Text Menu UI (Abdul MD — Roman Urdu & English)
'use strict'

const SC = { a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ' }
const sc = (t) => String(t).toLowerCase().replace(/[a-z]/g, (c) => SC[c])
const LINE = '━━━━━━━━━━━━━━━━━━━━━━'

function getCatsLib() {
  try { return require('./categories.js') } catch { return null }
}

function header(o = {}) {
  const botname = o.botname || global.botname || global.namaBot || 'Abdul MD'
  const rows = (arr) => arr.filter(Boolean).map(([k, v]) => `│ ◈ *${sc(k.padEnd(8, ' '))}*: ${v}`).join('\n')
  return [
    `╭${LINE}╮`,
    `│  ✦ *${sc(botname)}* ✦`,
    `│  ✨ Assalam-o-Alaikum *${o.name || 'Dost'}*!`,
    `│  ${o.ucapan || ucapan()}`,
    `╰${LINE}╯`,
    '',
    `╭─〔 🤖 *${sc('bot info')}* 〕`,
    rows([
      ['Bot', botname],
      ['Version', o.versi || global.versi || '4.2'],
      ['Mode', o.mode || 'Public'],
      o.total ? ['Commands', `${o.total} Active`] : null,
      ['Owner', o.owner || global.ownername || 'Abdul MD'],
      ['Edition', 'Roman Urdu + English']
    ]),
    `╰${LINE}`,
    '',
    `╭─〔 👤 *${sc('aap ki info')}* 〕`,
    rows([
      ['Naam', o.name || 'User'],
      ['Status', o.status || 'User'],
      ['Limit', o.limit || 'Free'],
      o.daftar ? ['Register', o.daftar] : null
    ]),
    `╰${LINE}`,
    o.readmore || ''
  ].join('\n')
}

const PAGE_SIZE = 150

function section(category, cmds = [], prefix = '.', opts = {}) {
  // Accept optional 4th param (ignored if legacy numeric seqNo was passed)
  const o = (opts && typeof opts === 'object') ? opts : {}
  const page = Math.max(1, Number(o.page) || 1)
  const pageSize = Math.max(20, Number(o.pageSize) || PAGE_SIZE)
  const clean = [...new Set((cmds || []).map((c) => String(c || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  if (!clean.length) return ''
  const cats = getCatsLib()
  const icon = cats ? cats.iconOf(category) : iconFor(category)
  const label = (cats ? cats.labelOf(category) : String(category)).toUpperCase()
  const totalPages = Math.max(1, Math.ceil(clean.length / pageSize))
  const curPage = Math.min(page, totalPages)
  const slice = o.all ? clean : clean.slice((curPage - 1) * pageSize, curPage * pageSize)
  const pageTag = (!o.all && totalPages > 1) ? ` • ${sc('page')} ${curPage}/${totalPages}` : ''
  const head = `╭─〔 ${icon} *${sc(label)} ${sc('menu')}* (${clean.length})${pageTag} 〕`
  const body = slice.map((c) => `│ ❖ \`${prefix}${c}\``).join('\n')
  const tail = `╰${LINE}`
  if (o.noBack) return `${head}\n${body}\n${tail}`
  return `${head}\n${body}\n${tail}\n↩️ \`${prefix}menu\``
}

function paginateSection(category, cmds = [], prefix = '.', page = 1, pageSize = PAGE_SIZE) {
  const clean = [...new Set((cmds || []).map((c) => String(c || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const totalPages = Math.max(1, Math.ceil(clean.length / pageSize))
  const curPage = Math.min(Math.max(1, Number(page) || 1), totalPages)
  return {
    text: section(category, clean, prefix, { page: curPage, pageSize }),
    page: curPage,
    totalPages,
    total: clean.length,
    hasNext: curPage < totalPages,
    nextPage: curPage < totalPages ? curPage + 1 : null
  }
}

function categories(cats = [], prefix = '.', counts = null) {
  const catsLib = getCatsLib()
  const ordered = catsLib ? catsLib.sortCats(cats) : [...cats].sort()
  const lines = [`📖 ${prefix}menu all — Tamam Commands`]
  ordered.forEach((c) => {
    const icon = catsLib ? catsLib.iconOf(c) : iconFor(c)
    const cnt = counts && counts[c] ? ` (${counts[c]})` : ''
    lines.push(`${icon} ${prefix}menu ${c}${cnt}`)
  })
  return `*MENU CATEGORIES* (${ordered.length})\n\n${lines.join('\n')}`
}

const EXTRA = { converter: '🔁', information: '📋', info: 'ℹ️', linode: '☁️', vps: '🖧', other: '🎲', survival: '🏕️', system: '⚙️', random: '🎲', main: '🏠', menfess: '💌', clan: '🛡️', crypto: '🪙', economy: '💰', github: '🐙', freefire: '🔥', genshin: '🌌', minecraft: '⛏️', mobilelegends: '🗡️', catur: '♟️', blackjack: '🃏', ceme: '🎴', gaple: '🁢', ludo: '🎲', monopoli: '🎩', mafia: '🕶️', ninja: '🥷', esport: '🏆', kampus: '🎓', koboy: '🤠', canvas: '🖌️', ephoto: '🌈', jpm: '📣', gacha: '🎰', dam: '⚫', bajaklaut: '🏴‍☠️', rich: '✨', islam: '🕌', tools: '🧰', fun: '🎉', movies: '🍿', shayari: '🥀', study: '📚', lifestyle: '💪' }
const POOL = ['🌟', '🔔', '🧩', '🚀', '🎯', '🪄', '🧿', '🦋', '🌙', '🍀', '🎈', '🪐', '🎁', '✨']

function iconFor(cat, taken = new Set()) {
  let meta = ''
  try { meta = require('./categories.js').known(cat) ? require('./categories.js').iconOf(cat) : '' } catch {}
  const key = String(cat).toLowerCase()
  let ic = meta || EXTRA[key] || EXTRA[Object.keys(EXTRA).find((k) => key.includes(k)) || ''] || ''
  if (!ic || taken.has(ic)) {
    let h = 0
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    ic = ''
    for (let i = 0; i < POOL.length; i++) {
      const c = POOL[(h + i) % POOL.length]
      if (!taken.has(c)) { ic = c; break }
    }
    ic = ic || '✨'
  }
  taken.add(ic)
  return ic
}

const ucapan = () => {
  const h = parseInt(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi', hour: 'numeric', hour12: false }), 10)
  return h < 5 ? '🌙 Shab Bakhair' : h < 12 ? '🌅 Subah Bakhair' : h < 17 ? '☀️ Din Bakhair' : h < 20 ? '🌤️ Shaam Bakhair' : '🌙 Shab Bakhair'
}

const footer = () => `© ${global.botname || 'Abdul MD'} • Roman Urdu & English Edition`

module.exports = { iconFor, sc, header, section, paginateSection, PAGE_SIZE, categories, ucapan, footer }
