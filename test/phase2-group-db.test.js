'use strict'

const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdul-phase2-test-'))
process.env.DATA_DIR = tmpDir
process.env.OWNER_NUMBER = '15550001234'

const atomic = require('../lib/atomic')
const config = require('../config')
const { createStore } = require('../lib/store')
const jstore = require('../lib/jstore')
const utils = require('../lib/utils')
const speedcache = require('../lib/speedcache')
const groups = require('../lib/groups')
const { handleAntiLink } = require('../lib/antilink')
const antispam = require('../lib/antispam')
const warns = require('../lib/warns')
const guard = require('../lib/guard')
const anticall = require('../lib/anticall')
const grouptools = require('../lib/grouptools')

function cleanup() {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
}

function makeMockSock({ groupJid, meta, lidMap = {} }) {
  const sent = []
  const kicked = []
  const rejectedCalls = []
  const sock = {
    user: { id: '15559990000:1@s.whatsapp.net', lid: '999000111:1@lid' },
    signalRepository: {
      lidMapping: {
        getPNForLID: async (lid) => lidMap[lid] || null,
        getLIDForPN: async (pn) => {
          for (const [k, v] of Object.entries(lidMap)) if (v === pn) return k
          return null
        }
      }
    },
    groupMetadata: async (jid) => (jid === groupJid ? meta : { id: jid, subject: 'Other', participants: [] }),
    sendMessage: async (jid, payload, opts) => {
      sent.push({ jid, payload, opts })
      return { key: { id: 'sent-' + sent.length } }
    },
    groupParticipantsUpdate: async (jid, targets, action) => {
      kicked.push({ jid, targets, action })
    },
    profilePictureUrl: async () => null,
    rejectCall: async (id, from) => { rejectedCalls.push({ id, from }) },
    updateBlockStatus: async () => {},
    _sent: sent,
    _kicked: kicked,
    _rejectedCalls: rejectedCalls
  }
  return sock
}

async function run() {
  // 1. Atomic writes & resolveDataPath
  const expectedDbFile = path.join(tmpDir, 'database', 'test-atomic.json')
  assert.strictEqual(atomic.resolveDbPath('test-atomic.json'), expectedDbFile)
  assert.strictEqual(config.resolveDataPath('settings.json'), path.join(tmpDir, 'settings.json'))

  atomic.writeJsonSync(expectedDbFile, { ok: 1 }, 2)
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(expectedDbFile, 'utf8')), { ok: 1 })
  await atomic.writeJsonAsync(expectedDbFile, { ok: 2 })
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(expectedDbFile, 'utf8')), { ok: 2 })
  const leftoverTmp = fs.readdirSync(path.join(tmpDir, 'database')).filter((f) => f.includes('.tmp'))
  assert.strictEqual(leftoverTmp.length, 0, 'no temp files should remain after atomic writes')

  // store.js & jstore.js flush cleanly inside DATA_DIR/database
  const st = createStore('p2store', { a: 0 })
  st.data.a = 42
  st.flush()
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(tmpDir, 'database', 'p2store.json'), 'utf8')), { a: 42 })

  const js = jstore.open('p2jstore', { b: 0 })
  js.data.b = 99
  js.flush()
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(tmpDir, 'database', 'p2jstore.json'), 'utf8')), { b: 99 })

  // 2. getGroupInfo with LID-only metadata + participantAlt + lidMapping
  const groupJid = '120363011122233344@g.us'
  const adminLid = '111222333444@lid'
  const adminPn = '923001112233@s.whatsapp.net'
  const memberLid = '555666777888@lid'
  const memberPn = '923005556677@s.whatsapp.net'
  const meta = {
    id: groupJid,
    subject: 'Phase2 Test Group',
    participants: [
      { id: '999000111@lid', admin: 'admin' }, // bot is admin by LID only
      { id: adminLid, admin: 'admin' }, // user is admin by LID only
      { id: memberLid, phoneNumber: memberPn, admin: null } // normal member with phoneNumber field
    ]
  }
  const sock = makeMockSock({
    groupJid,
    meta,
    lidMap: { [adminLid]: adminPn, [memberLid]: memberPn }
  })
  speedcache.invalidateGroup(groupJid)

  // Sender comes in as PN (participantAlt) even though group participant id is @lid
  const adminInfo = await utils.getGroupInfo(sock, groupJid, [adminPn, adminLid])
  assert.strictEqual(adminInfo.isBotAdmin, true, 'bot should be detected as admin via sock.user.lid')
  assert.strictEqual(adminInfo.isAdmin, true, 'admin should be detected via LID mapping / candidates')

  const adminInfoViaPnOnly = await utils.getGroupInfo(sock, groupJid, adminPn)
  assert.strictEqual(adminInfoViaPnOnly.isAdmin, true, 'admin should be detected from PN string via lidMapping')

  const memberInfo = await utils.getGroupInfo(sock, groupJid, memberPn)
  assert.strictEqual(memberInfo.isAdmin, false, 'regular member should not be admin')

  // getTargets prefers participantAlt for quoted message
  const targets = utils.getTargets({
    message: {
      extendedTextMessage: {
        text: '.kick',
        contextInfo: {
          quotedMessage: { conversation: 'hi' },
          participant: memberLid,
          participantAlt: memberPn,
          mentionedJid: [adminPn]
        }
      }
    }
  })
  assert.ok(targets.includes(adminPn))
  assert.ok(targets.includes(memberPn))
  assert.ok(!targets.includes(memberLid))

  // 3. AntiLink with LID & PN senders
  groups.setGroup(groupJid, { antilink: 'all', welcome: true, leave: true, badword: true, badwords: ['badword'] })
  const adminLinkOk = await handleAntiLink(sock, { key: { remoteJid: groupJid, participant: adminLid, participantAlt: adminPn, id: 'm1' } }, {
    from: groupJid,
    sender: adminPn,
    senderCandidates: [adminPn, adminLid],
    body: 'https://example.com',
    isOwner: false
  })
  assert.strictEqual(adminLinkOk, false, 'admin should bypass antilink even with LID')

  for (let i = 1; i <= 3; i++) {
    const handled = await handleAntiLink(sock, { key: { remoteJid: groupJid, participant: memberLid, participantAlt: memberPn, id: 'ml' + i } }, {
      from: groupJid,
      sender: memberPn,
      senderCandidates: [memberPn, memberLid],
      body: 'https://spam.example.com',
      isOwner: false
    })
    assert.strictEqual(handled, true, 'member link should be deleted and warned/kicked')
  }
  assert.ok(sock._kicked.some((k) => k.targets.includes(memberLid) && k.action === 'remove'), 'kick uses group participant JID (LID)')

  // 4. Warns across LID/PN alias arrays
  warns.clear(groupJid, [memberPn, memberLid])
  assert.strictEqual(warns.add(groupJid, [memberLid], 'r1'), 1)
  assert.strictEqual(warns.add(groupJid, [memberPn, memberLid], 'r2'), 2)
  assert.strictEqual(warns.list(groupJid, memberPn).length, 2)
  assert.strictEqual(warns.remove(groupJid, [memberLid, memberPn]), 1)
  warns.clear(groupJid, memberPn)
  assert.strictEqual(warns.list(groupJid, [memberPn, memberLid]).length, 0)

  // 5. AntiSpam check accepts candidate array
  let hit = null
  for (let i = 0; i < antispam.LIMIT; i++) {
    hit = antispam.check(groupJid, [memberPn, memberLid], { id: 'sp-' + i }, 100000 + i * 100)
  }
  assert.ok(hit && hit.keys.length === antispam.LIMIT, 'antispam triggers on burst')

  // 6. AFK set by PN, mentioned by LID, cleared by participantAlt
  guard.setAfk(memberPn, 'busy')
  const beforeLen = sock._sent.length
  await guard.handleAfk(sock, {
    key: { remoteJid: groupJid, participant: adminLid, participantAlt: adminPn, id: 'afk1' },
    message: { extendedTextMessage: { text: '@tag', contextInfo: { mentionedJid: [memberLid] } } }
  }, {
    from: groupJid,
    sender: adminPn,
    senderCandidates: [adminPn, adminLid],
    body: '@tag',
    prefix: '.'
  })
  const afkNotice = sock._sent.slice(beforeLen).find((x) => String(x.payload?.text || '').includes('AFK'))
  assert.ok(afkNotice, 'mentioning user via @lid should match AFK stored by PN')
  assert.deepStrictEqual(afkNotice.payload.mentions, [memberPn], 'AFK reply mention should resolve to valid PN JID')

  // Now AFK user sends a message with LID + participantAlt -> clears AFK
  const beforeClearLen = sock._sent.length
  await guard.handleAfk(sock, {
    key: { remoteJid: groupJid, participant: memberLid, participantAlt: memberPn, id: 'afk2' },
    message: { conversation: 'im back' }
  }, {
    from: groupJid,
    sender: memberLid,
    senderCandidates: [memberLid, memberPn],
    body: 'im back',
    prefix: '.'
  })
  const backNotice = sock._sent.slice(beforeClearLen).find((x) => String(x.payload?.text || '').includes('AFK dobara'))
  assert.ok(backNotice, 'AFK should clear when user returns via LID + participantAlt')

  // 7. isMutedFor respects admin LID
  groups.setGroup(groupJid, { muted: true })
  assert.strictEqual(await guard.isMutedFor(sock, { from: groupJid, sender: adminPn, senderCandidates: [adminPn, adminLid], command: 'ping' }), false)
  assert.strictEqual(await guard.isMutedFor(sock, { from: groupJid, sender: memberPn, senderCandidates: [memberPn, memberLid], command: 'ping' }), true)
  groups.setGroup(groupJid, { muted: false })

  // 8. welcome / leave participants with LID & phoneNumber
  const beforeWelcomeLen = sock._sent.length
  await groups.handleParticipants(sock, {
    id: groupJid,
    action: 'add',
    participants: [{ id: memberLid, phoneNumber: memberPn }]
  })
  const welcomeMsg = sock._sent.slice(beforeWelcomeLen).find((x) => String(x.payload?.text || x.payload?.caption || '').includes('Khush Aamdeed'))
  assert.ok(welcomeMsg, 'welcome message sent for LID participant with phoneNumber')
  assert.ok(String(welcomeMsg.payload.text || welcomeMsg.payload.caption).includes('@923005556677'))

  // 9. anticall skips owner call with participantAlt
  anticall.setMode('reject')
  await anticall.handle(sock, [{ id: 'c1', status: 'offer', from: '777888999@lid', participantAlt: '15550001234@s.whatsapp.net' }])
  assert.strictEqual(sock._rejectedCalls.length, 0, 'owner call with participantAlt must not be rejected')
  await anticall.handle(sock, [{ id: 'c2', status: 'offer', from: '923009998877@s.whatsapp.net' }])
  assert.strictEqual(sock._rejectedCalls.length, 1, 'non-owner call must be rejected')
  anticall.setMode('off')

  // 10. grouptools notes & observe
  grouptools.notes.set(groupJid, 'Rules', 'Be nice')
  assert.strictEqual(grouptools.notes.get(groupJid, 'rules')?.text, 'Be nice')

  console.log('ALL PHASE 2 TESTS PASSED')
}

run()
  .then(() => { cleanup(); process.exit(0) })
  .catch((err) => {
    console.error(err)
    cleanup()
    process.exit(1)
  })
