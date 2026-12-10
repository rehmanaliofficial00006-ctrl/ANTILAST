// cr: ABDUL X TECH
// Owner-only API management commands: .apistatus, .apilist, .apitest, .apirefresh, .apistats, .apilogs, .apion, .apioff
'use strict'
const abdulapi = require('../../lib/abdulapi.js')
const apistore = require('../../lib/apistore.js')

module.exports = {
  name: 'abdulapi-admin',
  command: ['apistatus', 'apilist', 'apitest', 'apirefresh', 'apistats', 'apilogs', 'apion', 'apioff'],
  category: 'owner',
  owner: true,
  desc: 'ABDUL X TECH API connection, sync, stats aur logs manage karein (Owner only)',
  usage: '.apistatus | .apilist [page] | .apitest | .apirefresh | .apistats | .apilogs | .apion | .apioff',
  run: async ({ command, text, prefix, reply }) => {
    const cmd = String(command || '').toLowerCase()

    if (cmd === 'apion') {
      abdulapi.setCommandsEnabled(true)
      const r = await abdulapi.sync({ silent: true })
      return reply(`✅ *ABDUL X TECH API commands ON.*\nSynced: *${r.total || 0}* endpoints (${r.added || 0} new).`)
    }

    if (cmd === 'apioff') {
      abdulapi.setCommandsEnabled(false)
      return reply('🛑 *ABDUL X TECH API commands OFF.* (Native bot commands chalti rahengi.)')
    }

    if (cmd === 'apirefresh') {
      const r = await abdulapi.sync({ silent: false })
      if (!r.ok) return reply(`❌ *API Refresh Failed:* ${r.error}`)
      return reply(`🔄 *API Sync Complete*\n• Total discovered: *${r.total}*\n• Added: *${r.added}*\n• Removed: *${r.removed}*`)
    }

    if (cmd === 'apistatus') {
      const st = abdulapi.getSyncState()
      const syncAge = st.lastSyncAt ? `${Math.round((Date.now() - st.lastSyncAt) / 1000)}s ago` : 'Never'
      return reply([
        '🌐 *ABDUL X TECH API STATUS*',
        `• *Configured:* ${st.configured ? '✅ Yes' : '❌ No (ABDUL_API_URL missing)'}`,
        `• *API Key(s):* ${st.hasKey ? `✅ ${st.keyCount} key(s)` : '⚠️ Missing'}`,
        `• *Commands:* ${st.enabled ? '✅ Enabled' : '🛑 Disabled'}`,
        `• *Last Sync:* ${st.lastSyncOk ? '✅ OK' : '⚠️ Not synced'} (${syncAge})`,
        `• *Discovered Tools:* ${st.totalDiscovered}`,
        `• *Auto-Registered:* ${st.syncedCommands}`,
        `• *Unavailable (missing key):* ${st.unavailableCount}`,
        ...(st.lastSyncError ? [`• *Last Error:* ${st.lastSyncError}`] : [])
      ].join('\n'))
    }

    if (cmd === 'apitest') {
      const t0 = Date.now()
      const [listRes, healthRes] = await Promise.all([
        abdulapi.getList({ timeout: 10000 }),
        abdulapi.getHealthCheck(false, { timeout: 10000 })
      ])
      const ms = Date.now() - t0
      if (!listRes.ok) {
        return reply(`❌ *API Test Failed* (${ms}ms)\n• Status: ${listRes.status}\n• Error: ${listRes.error || 'Unreachable'}`)
      }
      const total = Array.isArray(listRes.data?.tools) ? listRes.data.tools.length : 0
      const healthOk = healthRes.ok ? '✅ Healthy' : `⚠️ HTTP ${healthRes.status}`
      return reply([
        `✅ *API Connectivity OK* (${ms}ms)`,
        `• */api/list:* ${total} endpoints`,
        `• */api/health-check:* ${healthOk}`
      ].join('\n'))
    }

    if (cmd === 'apilist') {
      const tools = abdulapi.getDiscoveredTools()
      const customEps = apistore.list().endpoints
      const page = Math.max(1, parseInt(String(text || '').trim(), 10) || 1)
      const perPage = 30
      const all = tools.map((t) => `${t.unavailableReason ? '⚠️' : '✅'} ${prefix}${t.name}`)
      const totalPages = Math.max(1, Math.ceil(all.length / perPage))
      const slice = all.slice((page - 1) * perPage, page * perPage)
      return reply([
        `📋 *Discovered APIs* (${tools.length} server, ${customEps.length} custom) — Page ${page}/${totalPages}`,
        slice.join('\n') || '(empty)',
        ...(totalPages > 1 ? [`\nNext: *${prefix}apilist ${page < totalPages ? page + 1 : 1}*`] : [])
      ].join('\n'))
    }

    if (cmd === 'apistats') {
      const local = abdulapi.getLocalStats()
      const srv = await abdulapi.getStats({ timeout: 8000 })
      const topLocal = Object.entries(local.perTool).sort((a, b) => b[1] - a[1]).slice(0, 8)
      const lines = [
        '📊 *API REQUEST STATISTICS*',
        `• *Bot Session:* ${local.total} total (${local.ok} ok, ${local.errors} err)`,
        ...(topLocal.length ? ['• *Top Bot Endpoints:* ' + topLocal.map(([k, v]) => `${k}(${v})`).join(', ')] : [])
      ]
      if (srv.ok && srv.data) {
        lines.push(`• *Server Total:* ${srv.data.total_requests ?? 0} (uptime ${srv.data.uptime_seconds ?? 0}s)`)
      }
      return reply(lines.join('\n'))
    }

    if (cmd === 'apilogs') {
      const logs = abdulapi.getLocalLogs().slice(0, 12)
      const srv = await abdulapi.getRequests({ timeout: 8000 })
      const lines = ['🧾 *RECENT API LOGS (Bot)*']
      if (!logs.length) {
        lines.push('• Abhi tak koi API call log nahi hai.')
      } else {
        for (const l of logs) {
          lines.push(`${l.ok ? '✅' : '❌'} \`${l.endpoint}\` [${l.status}] ${l.ms}ms${l.error ? ` — ${l.error}` : ''}`)
        }
      }
      if (srv.ok && Array.isArray(srv.data?.requests) && srv.data.requests.length) {
        lines.push('', '🖥️ *Recent Server Requests:*')
        for (const r of srv.data.requests.slice(0, 8)) {
          lines.push(`• ${r.tool || r.name || '?'} [${r.status || '?'}] ${r.ms || 0}ms`)
        }
      }
      return reply(lines.join('\n'))
    }
  }
}
