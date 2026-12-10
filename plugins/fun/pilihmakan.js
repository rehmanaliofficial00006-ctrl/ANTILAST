// cr: Abdul MD
const fs = require('fs')
const path = require('path')
const { pick, shuffle } = require('../../lib/fx')
const FALLBACK_FOOD = { berat: ['Nasi Padang', 'Fried Rice Spesial', 'Chicken Geprek', 'Rawon', 'Soto Chicken', 'Gado-gado', 'Meatball Urat', 'Mie Chicken', 'Rice Uduk', 'Satay Chicken', 'Pecel Lele', 'Rendang', 'Rice Liwet', 'Gudeg', 'Coto Makassar'], ringan: ['Roti Bakar', 'Batagor', 'Siomay', 'Martabak Mini', 'Banana Fried', 'Porridge Chicken', 'Lontong Vegetable', 'Cilok', 'Potato Fried', 'Dimsum'], minum: ['Es Teh Manis', 'Coffee Milk', 'Boba', 'Es Orange', 'Matcha Latte', 'Wedang Jahe', 'Es Campur', 'Jus Avocado', 'Tea Withdraw karein', 'Coklat Panas'] }
let FOOD = FALLBACK_FOOD
try {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../../lib/data/content/pilihmakan.json'), 'utf8'))
  if (raw && Array.isArray(raw.berat) && Array.isArray(raw.ringan) && Array.isArray(raw.minum)) FOOD = raw
} catch {}
module.exports = {
  name: 'pilihmakan', command: ['pilihmakan', 'makanapa', 'laper'], category: 'fun', emoji: '🍽️', desc: 'Confused eat kya? Taake bot jo chunein', usage: '[berat|ringan|minum]',
  run: async ({ args, reply }) => {
    const k = (args[0] || '').toLowerCase()
    const cat = FOOD[k] ? k : 'berat'
    const m = pick(FOOD[cat], `pilihmakan_${cat}`)
    const alt = shuffle([...FOOD.berat, ...FOOD.ringan]).filter((x) => x !== m).slice(0, 2)
    await reply(`🍽️ *EAT KYA Din Ye?*\n\n🎯 *${m}*\n🥤 Minumnya: *${pick(FOOD.minum, 'pilihmakan_minum')}*\n\nCadangan: ${alt.join(' / ')}\n_Kategori: bhaari, halka, minum_`)
  }
}
