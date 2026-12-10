const fs = require('fs')
const path = require('path')

function resolveDataPath(...parts) {
  try {
    const cfg = require('../config')
    if (cfg && typeof cfg.resolveDataPath === 'function') {
      return cfg.resolveDataPath(...parts)
    }
  } catch {}
  const root = String(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || '').trim()
  return root ? path.join(root, ...parts) : path.join(__dirname, '..', ...parts)
}

function resolveDbPath(...parts) {
  return resolveDataPath('database', ...parts)
}

function makeTmpPath(filePath) {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${filePath}.${process.pid}.${Date.now()}.${rand}.tmp`
}

function atomicWriteSync(filePath, content, encoding = 'utf8') {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = makeTmpPath(filePath)
  try {
    fs.writeFileSync(tmp, content, encoding)
    fs.renameSync(tmp, filePath)
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
    } catch {}
    throw err
  }
}

async function atomicWriteAsync(filePath, content, encoding = 'utf8') {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
  const tmp = makeTmpPath(filePath)
  try {
    await fs.promises.writeFile(tmp, content, encoding)
    await fs.promises.rename(tmp, filePath)
  } catch (err) {
    try {
      await fs.promises.unlink(tmp)
    } catch {}
    throw err
  }
}

function writeJsonSync(filePath, data, spaces = 0) {
  const json = spaces ? JSON.stringify(data, null, spaces) : JSON.stringify(data)
  atomicWriteSync(filePath, json, 'utf8')
}

async function writeJsonAsync(filePath, data, spaces = 0) {
  const json = spaces ? JSON.stringify(data, null, spaces) : JSON.stringify(data)
  await atomicWriteAsync(filePath, json, 'utf8')
}

module.exports = {
  resolveDataPath,
  resolveDbPath,
  atomicWriteSync,
  atomicWriteAsync,
  writeJsonSync,
  writeJsonAsync
}
