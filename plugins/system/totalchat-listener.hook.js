// cr: Abdul MD
// _system/_totalchat-listener — ek file: metadata + code feature (gabungan se engine2/plugins/_system/_totalchat-listener.js)
const __hm = require("../../lib/adapter/e2.js")
const __vdir = require('path').join(__dirname, "../../lib/ext/plugins/_system").split('\\').join('/')
module.exports = __hm.module("_system/_totalchat-listener", async function () {
  const __dirname = __vdir, __filename = __vdir + '/_totalchat-listener.js'
  const __hmDef = (m) => (m && m.__esModule ? m.default : m);
  const __hmExports = {};
  const fs = __hmDef(require("fs"));
  const { resolveDbPath, writeJsonSync } = require("../../lib/atomic.js");
  
  
  
  const dbPath = resolveDbPath('chat.json')
  
  
  
  /* ================= INIT DB ================= */
  
  const ensureDB = () => {
  
      if (!fs.existsSync(dbPath)) {
  
          writeJsonSync(dbPath, {})
  
      }
  
  }
  
  
  
  /* ================= LOAD ================= */
  
  const loadDB = () => {
  
      try {
  
          ensureDB()
  
          return JSON.parse(fs.readFileSync(dbPath))
  
      } catch {
  
          return {}
  
      }
  
  }
  
  
  
  /* ================= SAVE ================= */
  
  const saveDB = (data) => {
  
      writeJsonSync(dbPath, data, 2)
  
  }
  
  
  
  /* ================= LISTENER ================= */
  
  async function before(m) {
  
      if (!m.isGroup) return
  
      if (!m.sender) return
  
      if (m.key.fromMe) return
  
  
  
      let db = loadDB()
  
  
  
      if (!db[m.chat]) db[m.chat] = {}
  
      if (!db[m.chat][m.sender]) db[m.chat][m.sender] = 0
  
  
  
      db[m.chat][m.sender] += 1
  
  
  
      saveDB(db)
  
  }
  Object.defineProperty(__hmExports, "before", { enumerable: true, get: () => before });
  return __hmExports
})
