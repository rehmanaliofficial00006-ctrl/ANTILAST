#!/usr/bin/env node
// scripts/check-plugins.js — Load-check every plugin under plugins/ by category
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const PLUGINS_DIR = path.join(ROOT, 'plugins')

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdulmd-checkplugins-'))
if (!process.env.OWNER_NUMBER) process.env.OWNER_NUMBER = '923000000000'
if (!process.env.DATA_DIR) process.env.DATA_DIR = tmpDir

function walkJs(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkJs(full))
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full)
  }
  return out.sort()
}

function classifyError(err) {
  const msg = String(err && (err.stack || err.message || err))
  if (err && err.code === 'MODULE_NOT_FOUND') {
    const m = msg.match(/Cannot find module '([^']+)'/)
    return { kind: 'missingModule', detail: m ? m[1] : msg.split('\n')[0] }
  }
  if (/([A-Z0-9_]{3,}_(?:KEY|TOKEN|URL|SECRET|ID)|OWNER_NUMBER).*(missing|not set|set nahi hai|required)/i.test(msg)) {
    return { kind: 'missingEnv', detail: msg.split('\n')[0] }
  }
  return { kind: 'loadError', detail: msg.split('\n')[0] }
}

async function main() {
  const files = walkJs(PLUGINS_DIR)
  const byCat = new Map()
  const totals = { total: 0, ok: 0, missingModule: 0, missingEnv: 0, loadError: 0 }
  const failures = []

  for (const file of files) {
    const rel = path.relative(PLUGINS_DIR, file).replace(/\\/g, '/')
    const cat = rel.includes('/') ? rel.split('/')[0] : 'root'
    if (!byCat.has(cat)) {
      byCat.set(cat, { total: 0, ok: 0, missingModule: 0, missingEnv: 0, loadError: 0 })
    }
    const stat = byCat.get(cat)
    stat.total++
    totals.total++

    try {
      const mod = require(file)
      if (mod && typeof mod.then === 'function') {
        await mod
      }
      stat.ok++
      totals.ok++
    } catch (err) {
      const { kind, detail } = classifyError(err)
      stat[kind]++
      totals[kind]++
      failures.push({ cat, rel, kind, detail })
    }
  }

  console.log('\n=== ABDUL MD PLUGIN LOAD CHECK ===\n')
  console.log(
    'Category'.padEnd(16),
    'Total'.padStart(6),
    'OK'.padStart(6),
    'ModMiss'.padStart(8),
    'EnvMiss'.padStart(8),
    'Error'.padStart(7)
  )
  console.log('-'.repeat(58))
  for (const cat of [...byCat.keys()].sort()) {
    const s = byCat.get(cat)
    console.log(
      cat.padEnd(16),
      String(s.total).padStart(6),
      String(s.ok).padStart(6),
      String(s.missingModule).padStart(8),
      String(s.missingEnv).padStart(8),
      String(s.loadError).padStart(7)
    )
  }
  console.log('-'.repeat(58))
  console.log(
    'TOTAL'.padEnd(16),
    String(totals.total).padStart(6),
    String(totals.ok).padStart(6),
    String(totals.missingModule).padStart(8),
    String(totals.missingEnv).padStart(8),
    String(totals.loadError).padStart(7)
  )

  if (failures.length) {
    console.log(`\nFailures (${failures.length}):`)
    for (const f of failures.slice(0, 100)) {
      console.log(` - [${f.kind}] plugins/${f.rel}: ${f.detail}`)
    }
  } else {
    console.log('\nAll plugins loaded cleanly with 0 errors.')
  }

  try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
  if (totals.missingModule > 0 || totals.loadError > 0) process.exit(1)
}

main().catch((e) => {
  console.error(e)
  try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
  process.exit(1)
})
