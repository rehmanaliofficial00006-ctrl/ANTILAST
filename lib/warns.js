// cr: Abdul MD
// Warning (warn) per group
const { createStore } = require('./store')
const { userOf } = require('./utils')

const store = createStore('warns', {})
const d = store.data

const toIds = (user) => {
  const list = Array.isArray(user) ? user : [user]
  return [...new Set(list.map(userOf).filter(Boolean))]
}

const findKey = (group, user) => {
  const g = d[group]
  if (!g) return toIds(user)[0] || ''
  const ids = toIds(user)
  return ids.find((id) => Array.isArray(g[id]) && g[id].length) || ids[0] || ''
}

const list = (group, user) => {
  const g = d[group]
  if (!g) return []
  const ids = toIds(user)
  for (const id of ids) {
    if (Array.isArray(g[id]) && g[id].length) return g[id]
  }
  return []
}

function add(group, user, reason) {
  d[group] = d[group] || {}
  const ids = toIds(user)
  const primary = ids[0]
  if (!primary) return 0
  // Consolidate any stale alias bucket under primary
  const merged = [...(d[group][primary] || [])]
  for (const id of ids.slice(1)) {
    if (Array.isArray(d[group][id])) {
      merged.push(...d[group][id])
      delete d[group][id]
    }
  }
  merged.push({ reason: reason || '-', time: Date.now() })
  d[group][primary] = merged
  store.save()
  return merged.length
}

function remove(group, user) {
  const key = findKey(group, user)
  const arr = d[group]?.[key]
  if (!arr?.length) return 0
  arr.pop()
  if (!arr.length) delete d[group][key]
  store.save()
  return arr.length
}

function clear(group, user) {
  if (!d[group]) return
  let changed = false
  for (const id of toIds(user)) {
    if (d[group][id]) {
      delete d[group][id]
      changed = true
    }
  }
  if (changed) store.save()
}

module.exports = { list, add, remove, clear }
