// cr: Abdul MD
// main/menu — ek file: metadata + code feature (gabungan se engine5/plugins/main/menu.js)
const __hm = require("../../lib/adapter/e5.js")
const __meta = {
  "name": "menu",
  "command": [
    "menu",
    "help"
  ],
  "category": "info",
  "desc": "Abdul MD ka khubsurat main menu kholein",
  "usage": ".menu [Category|all]"
}
const __vdir = require('path').join(__dirname, "../../lib/ext/plugins/main").split('\\').join('/')
module.exports = __hm.plugin("main/menu", __meta, async function () {
  const __dirname = __vdir, __filename = __vdir + '/menu.js'
  const __hmDef = (m) => (m && m.__esModule ? m.default : m);
  const __hmUrl = require('url').pathToFileURL(__filename).href;
  const __hmExports = {};
  const fs = __hmDef(require("fs"));
  const path = __hmDef(require("path"));
  const { fileURLToPath } = require("url");
  
  const handler = async (m, { sock, getMenuData, usedPrefix, isOwner, isPremium, text, botSet, getMenuConfig, isJadiBot, db, richMenu }) => {
  
  	// Display modern (bergaya referensi): `.menu` = banner + BOT INFO/Aap + Button; `.menu list` = list Chunein Menu
  	{
  		const _t = (text || '').trim().toLowerCase()
  		if (_t === '' || _t === 'list') {
  			try {
  				const modern = require('../../lib/modernmenu.js')
  				const raw = getMenuData() || {}
  				const categories = {}
  				let totalCmds = 0
  				for (const [cat, cmds] of Object.entries(raw)) {
  					const n = (cmds || []).length
  					if (n) { categories[cat] = cmds; totalCmds += n }
  				}
  				if (_t === 'list') {
  					if (await modern.sendMenuList(sock, m, { categories, totalCmds })) return
  				} else {
  					const jam = parseInt(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi', hour: 'numeric', hour12: false }), 10)
  					const greet = jam < 12 ? '🌅 Subah Bakhair' : jam < 17 ? '☀️ Din Bakhair' : jam < 20 ? '🌤️ Shaam Bakhair' : '🌙 Shab Bakhair'
  					const l = (isOwner || isPremium) ? null : db.getLimitInfo(m.sender)
  					const ok = await modern.sendMainMenu(sock, m, {
  						isOwner, isPremium, greet, totalCmds,
  						name: m.pushName || 'Dost',
  						limitText: l ? `${l.limit}/${l.max}` : 'unlimited',
  						botVersion: require('../../package.json').version
  					})
  					if (ok) return
  				}
  			} catch (err) {
  				console.log('[MENU] menu modern nakaam, istemal karein menu text:', err.message)
  			}
  		}
  	}
  	// mode rich (.uimode rich): Card menu interaktif Abdul MD; mode text ya nakaam -> aage barhein Menu par text neeche
  	if (typeof richMenu === 'function' && await richMenu((text || '').trim().toLowerCase())) return
  
  	const rawMenu = getMenuData()
  	const forceText = ['text', 'biasa'].includes((text || '').trim().toLowerCase()) // `.menu text` = menu text polos
	const subRaw = forceText ? '' : (text || '').trim().toLowerCase()
  
  	const catsLib = require("../../lib/categories.js")
  	const menu = {}
  	const cmdCatMap = new Map()
  	for (const [rawCat, cmds] of Object.entries(rawMenu || {})) {
  		const cat = catsLib.canon(rawCat)
  		const extracted = (cmds || []).map(c => {
  			if (typeof c === 'string') return c
  			if (Array.isArray(c)) return c[0]
  			const cmd = c.cmd ?? c.command
  			if (Array.isArray(cmd)) return cmd[0]
  			if (typeof cmd === 'string') return cmd
  			return String(c || '')
  		}).filter(Boolean)
  		for (const c of extracted) { if (!cmdCatMap.has(c)) cmdCatMap.set(c, cat) }
  		menu[cat] = [...new Set([...(menu[cat] || []), ...extracted])].sort((a, b) => a.localeCompare(b))
  	}
  	const orderedCats = catsLib.sortCats(Object.keys(menu).filter((c) => menu[c]?.length))
  	const countsMap = {}
  	for (const c of orderedCats) countsMap[c] = menu[c].length

  	const limitInfo = (isOwner || isPremium) ? 'unlimited' : (() => { const l = db.getLimitInfo(m.sender); return `${l.limit}/${l.max}` })()
  	const greeting = m.pushName || 'Dost'
  	const hm = require("../../lib/haimiyamenu.js")
  	const chCtx = (() => { try { return require("../../lib/channelctx.js") } catch { return null } })()
  	const totalCmd = orderedCats.reduce((n, c) => n + menu[c].length, 0)
  	const head = hm.header({
  		ucapan: hm.ucapan(), name: m.pushName || greeting, botname: global.botname || global.namaBot,
  		versi: global.versi, mode: botSet.public ? 'Public' : 'Self', total: totalCmd,
  		owner: global.namaOwner, status: isOwner ? 'Owner' : isPremium ? 'Premium' : 'User', limit: limitInfo
  	})

  	const sendMenuMsg = async (textBody, buttons) => {
  		const contextInfo = chCtx ? chCtx.channelContext({ mentionedJid: [] }, { isMenu: true }) : { mentionedJid: [] }
  		if (Array.isArray(buttons) && buttons.length && typeof sock.sendButtons === 'function') {
  			try {
  				await sock.sendButtons(m.chat, {
  					text: textBody,
  					footer: hm.footer(),
  					contextInfo,
  					__menuHandled: true,
  					buttons
  				}, { quoted: m })
  				return
  			} catch {}
  		}
  		return sock.sendMessage(m.chat, { text: textBody, contextInfo, __menuHandled: true }, { quoted: m })
  	}

  	if (subRaw === 'lite' || subRaw === 'top' || subRaw === 'top100') {
  		let top = []
  		try { top = require("../../lib/cmdstats.js").topCmds(100).map(([c]) => c).filter((c) => cmdCatMap.has(c)) } catch {}
  		if (top.length < 100) {
  			for (const c of orderedCats) {
  				for (const name of (menu[c] || []).slice(0, 6)) {
  					if (!top.includes(name)) top.push(name)
  					if (top.length >= 100) break
  				}
  				if (top.length >= 100) break
  			}
  		}
  		const liteMap = {}
  		for (const name of top.slice(0, 100)) {
  			const c = cmdCatMap.get(name) || 'other'
  			liteMap[c] = liteMap[c] || []
  			liteMap[c].push(name)
  		}
  		const liteCats = catsLib.sortCats(Object.keys(liteMap))
  		const sections = liteCats.map((c) => hm.section(c, liteMap[c], usedPrefix, { noBack: true, all: true })).filter(Boolean).join('\n\n')
  		const liteText = `⭐ *LITE MENU — TOP ${top.slice(0, 100).length} COMMANDS*\n\n${sections}\n\n↩️ ${usedPrefix}menu · 📖 ${usedPrefix}allmenu`
  		const buttons = [
  			{ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '☰ Menu List', id: `${usedPrefix}menu list` }) },
  			{ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '📖 All Commands', id: `${usedPrefix}allmenu` }) }
  		]
  		return sendMenuMsg(liteText, buttons)
  	}

  	if (subRaw === 'all') {
  		const teksAll = head + '\n\n' + orderedCats.map((cat) => hm.section(cat, menu[cat], usedPrefix, { noBack: true, all: true })).filter(Boolean).join('\n\n') + `\n\n↩️ ${usedPrefix}menu`
  		return sendMenuMsg(teksAll)
  	}

  	if (subRaw) {
  		const parts = subRaw.split(/\s+/)
  		const catArg = parts[0]
  		const pageNum = Math.max(1, parseInt(parts[1], 10) || 1)
  		const folder = catsLib.canon(catArg)
  		if (menu[folder]?.length) {
  			const pg = hm.paginateSection(folder, menu[folder], usedPrefix, pageNum, hm.PAGE_SIZE)
  			const buttons = []
  			if (pg.hasNext) {
  				buttons.push({
  					name: 'quick_reply',
  					buttonParamsJson: JSON.stringify({ display_text: 'Next page ▶️', id: `${usedPrefix}menu ${folder} ${pg.nextPage}` })
  				})
  			}
  			buttons.push({ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '↩️ Main Menu', id: `${usedPrefix}menu` }) })
  			return sendMenuMsg(pg.text, buttons)
  		}
  		const notFoundText = `*Category ${catArg}* nahi mila.\n\n` + hm.categories(orderedCats, usedPrefix, countsMap)
  		return sendMenuMsg(notFoundText)
  	}

  	const teks = head + '\n\n' + hm.categories(orderedCats, usedPrefix, countsMap) + '\n\n' + `Type karein *${usedPrefix}menu all* tamam commands dekhne ke liye, *${usedPrefix}menu lite* top 100 ke liye, ya *${usedPrefix}menu <category>* kisi ek category ke liye.`
  	return sendMenuMsg(teks)
  }
  
  handler.command = ['menu']
  const __hmDefault = handler
  Object.defineProperty(__hmExports, "default", { enumerable: true, get: () => __hmDefault });
  return __hmExports
})
