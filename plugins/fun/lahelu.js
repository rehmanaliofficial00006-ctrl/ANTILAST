// cr: Abdul MD
// random/lahelu — ek file: metadata + code feature (gabungan se engine3/plugins/random/lahelu.js)
const __hm = require("../../lib/adapter/e3.js")
const __meta = {
  "name": "lahelu",
  "command": [
    "lahelu",
    "randommeme"
  ],
  "category": "fun",
  "desc": "Random Image lahelu",
  "usage": ".lahelu",
  "owner": false,
  "group": false,
  "private": false,
  "premium": false,
  "admin": false,
  "botAdmin": false,
  "cooldown": 5,
  "energi": 1,
  "needs": {
    "apikeys": [],
    "scrapers": [],
    "assets": []
  }
}
const __vdir = require('path').join(__dirname, "../../lib/ext/plugins/random").split('\\').join('/')
module.exports = __hm.plugin("random/lahelu", __meta, async function () {
  const __dirname = __vdir, __filename = __vdir + '/lahelu.js'
  const __hmDef = (m) => (m && m.__esModule ? m.default : m);
  const __hmExports = {};
  const axios = __hmDef(require("axios"));
  const config = __hmDef(require("../../lib/ext/config.e3.js"));
  const norepeat = require("../../lib/norepeat.js");
  const te = __hmDef(require("../../lib/ext/src/lib/haimiya-error.js"));
  const pluginConfig = {
      name: 'lahelu',
      alias: ['randommeme'],
      category: 'fun',
      description: 'Random tasveer lahelu',
      usage: '.lahelu',
      example: '.lahelu',
      isOwner: false,
      isPremium: false,
      isGroup: false,
      isPrivate: false,
      cooldown: 5,
      energi: 1,
      isEnabled: true
  }
  
  async function handler(m, { sock }) {
      const api = 'https://api.cuki.biz.id/api/random/lahelu?apikey=' + ((global.apiKeys && global.apiKeys.cuki) || '') + ''
      await m.react('🕕')
      
      try {
          const random = await norepeat.pickUniqueApi('lahelu', m.chat, async () => {
              const res = (await axios.get(api, { timeout: 20000 })).data
              const list = Array.isArray(res?.data) ? res.data : []
              return list.length ? norepeat.pick('lahelu_batch', m.chat, list) : null
          }, (r) => r?.postID || r?.media || r?.title)
          if (!random || !random.media) {
              await m.react('❌')
              return m.reply('❌ Lahelu se data nahi mila.')
          }
          if(random.media.includes('.mp4')) {
              await sock.sendMedia(m.chat, random.media, random.title, m, {
                  type: 'video'
              })
          } else {
              await sock.sendMedia(m.chat, random.media, random.title, m, {
                  type: 'image'
              })
          }
          await m.react('✅')
      } catch (e) {
          await m.react('☢')
          m.reply(te(m.prefix, m.command, m.pushName))
      }
  }
  
  
  Object.defineProperty(__hmExports, "config", { enumerable: true, get: () => pluginConfig });
  Object.defineProperty(__hmExports, "handler", { enumerable: true, get: () => handler });
  return __hmExports
})
