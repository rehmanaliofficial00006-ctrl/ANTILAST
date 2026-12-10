// cr: ABDUL X TECH
// .apimenu — 🌐 ABDUL X TECH API Menu (auto-discovered categories, descriptions, usage & pagination)
'use strict'
const abdulapi = require('../../lib/abdulapi.js')

const PAGE_SIZE = 4 // categories per page

module.exports = {
  name: 'apimenu',
  command: ['apimenu', 'apimenus'],
  category: 'abdulapi',
  desc: 'ABDUL X TECH API commands ka category-wise menu dekhein',
  usage: '.apimenu [page|category]',
  run: async ({ text, prefix, reply }) => {
    const st = abdulapi.getSyncState()
    if (!st.configured) {
      return reply('⚠️ *ABDUL_API_URL* set nahi hai. Railway Variables mein API URL aur Key set karein.')
    }
    if (!st.enabled) {
      return reply('⚠️ *ABDUL X TECH API* commands abhi disabled hain (`ABDUL_API_COMMANDS=0` ya `.apioff`).')
    }
    if (!abdulapi.getDiscoveredTools().length) {
      await abdulapi.sync({ silent: true })
    }

    const sections = abdulapi.getMenuSections()
    if (!sections.length) {
      return reply('⚠️ Koi available API endpoint nahi mila. Owner `.apirefresh` ya `.apitest` chalayein.')
    }

    const arg = String(text || '').trim().toLowerCase()
    let filtered = sections
    let page = 1

    if (arg && !/^\d+$/.test(arg)) {
      const match = sections.filter((s) => s.id === arg || s.title.toLowerCase().includes(arg))
      if (match.length) filtered = match
    } else if (/^\d+$/.test(arg)) {
      page = Math.max(1, parseInt(arg, 10) || 1)
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    if (page > totalPages) page = totalPages
    const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

    const SC = { a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ' }
    const sc = (t) => String(t).toLowerCase().replace(/[a-z]/g, (c) => SC[c])

    const totalAvailable = sections.reduce((n, s) => n + s.tools.length, 0)
    const lines = [
      `╭───〔 🌐 *${sc('abdul x tech api')}* 〕───╮`,
      `│ ◈ *${sc('available')}:* ${totalAvailable} endpoints`,
      `│ ◈ *${sc('page')}:* ${page}/${totalPages}`,
      `╰──────────────────────────╯`,
      ''
    ]

    for (const sec of slice) {
      lines.push(`╭─〔 *${sec.title}* (${sec.tools.length}) 〕`)
      for (const t of sec.tools) {
        const usageArgs = (t.params || []).filter((p) => p !== 'format').slice(0, 2).map((p) => `<${p}>`).join(' ')
        const usage = `${prefix}${t.name}${usageArgs ? ' ' + usageArgs : ''}`
        const desc = t.desc ? ` — ${t.desc.slice(0, 65)}` : ''
        lines.push(`│ ❖ \`${usage}\`${desc}`)
      }
      lines.push('╰──────────────────────────', '')
    }

    if (totalPages > 1) {
      lines.push(`📄 Next page: *${prefix}apimenu ${page < totalPages ? page + 1 : 1}*`)
    }
    lines.push(`🔎 Filter by category: *${prefix}apimenu ai* | *youtube* | *islam* | *image*`)

    return reply(lines.join('\n').trim())
  }
}
