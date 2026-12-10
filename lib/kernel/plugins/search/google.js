// cr: Abdul MD
import { rbRun, rbRegister } from '../../lib/engine/plugins.js'

// ───────── logika feature (pehle wala mein lib/) ─────────
const libs = {
    "google": async ({ rbLib }) => {
      const cheerio = (await import('cheerio'))
      const axios = (__m => __m.default ?? __m)((await import('axios')))

      const ENGINE_CONFIG = Object.freeze({
        TARGET_HOST: 'bmV3cy5nb29nbGUuY29t',
        DEFAULT_LANG: 'id',
        DEFAULT_REGION: 'ID',
        NETWORK_TIMEOUT: 8500,
        UA_POOL:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      })

      class GoogleScraperKernel {
        constructor() {
          this.resolverHost = Buffer.from(
            ENGINE_CONFIG.TARGET_HOST,
            'base64',
          ).toString('utf-8')
        }

        $extractCipherPayload(sourceUrl) {
          if (!sourceUrl || typeof sourceUrl !== 'string') return null
          const pointer = sourceUrl.indexOf('articles/')
          if (pointer === -1) return null
          return sourceUrl.substring(pointer + 9).split('?')[0]
        }

        $transformSerialization(cipherText) {
          let serialized = cipherText.replace(/-/g, '+').replace(/_/g, '/')
          const padMetric = serialized.length % 4
          if (padMetric > 0) {
            serialized += '='.repeat(4 - padMetric)
          }
          return serialized
        }

        compileBinaryPayload(rawUrl) {
          try {
            const token = this.$extractCipherPayload(rawUrl)
            if (!token) return rawUrl

            const targetMatrix = this.$transformSerialization(token)
            const byteBuffer = Buffer.from(targetMatrix, 'base64')
            const streamOutput = byteBuffer.toString('utf-8')

            const urlVector = streamOutput.match(/https?:\/\/[^\s"\><]+/g)
            return urlVector && urlVector.length > 0 ? urlVector[0] : rawUrl
          } catch {
            return rawUrl
          }
        }

        async executeQueryPipeline(searchToken) {
          if (!searchToken || searchToken.trim().length === 0) {
            return { status: false, error: 'Query nahi ijazat khali' }
          }

          const queryHex = encodeURIComponent(searchToken)
          const endpointUri = `https://${this.resolverHost}/rss/search?q=${queryHex}&hl=${ENGINE_CONFIG.DEFAULT_LANG}&gl=${ENGINE_CONFIG.DEFAULT_REGION}&ceid=${ENGINE_CONFIG.DEFAULT_REGION}:${ENGINE_CONFIG.DEFAULT_LANG}`

          try {
            const networkResponse = await axios.get(endpointUri, {
              timeout: ENGINE_CONFIG.NETWORK_TIMEOUT,
              headers: {
                'User-Agent': ENGINE_CONFIG.UA_POOL,
                'X-Engine-Context': 'Production-Kernel-v3.0.4',
              },
            })

            if (networkResponse.status !== 200) {
              throw new Error(`Network core rejected stream with status: ${networkResponse.status}`)
            }

            const documentContext = cheerio.load(networkResponse.data, {
              xmlMode: true,
            })
            const allocationPool = []

            documentContext('item').each((index, structuralNode) => {
              const nodeLink = documentContext(structuralNode).find('link').text()
              const processedAddress = this.compileBinaryPayload(nodeLink)

              allocationPool.push({
                index_node: index + 1,
                resource_title: documentContext(structuralNode).find('title').text(),
                resolved_endpoint: processedAddress,
                temporal_stamp: documentContext(structuralNode).find('pubDate').text(),
                origin_node: documentContext(structuralNode).find('source').text(),
              })
            })

            return { status: true, results: allocationPool }
          } catch (pipelineError) {
            return { status: false, error: pipelineError.message }
          }
        }
      }

      async function GoogleSearch(query) {
        const q = String(query || '').trim()
        if (!q) return { status: false, error: 'Query nahi ijazat khali' }

        const mapItems = (list, defaultOrigin) =>
          (list || []).slice(0, 10).map((item, idx) => ({
            index_node: idx + 1,
            resource_title: String(item.title || item.resource_title || '').trim(),
            resolved_endpoint: String(item.link || item.url || item.resolved_endpoint || '').trim(),
            temporal_stamp: String(item.snippet || item.temporal_stamp || '').trim(),
            origin_node: String(item.origin_node || defaultOrigin || '').trim(),
          })).filter(x => x.resource_title && x.resolved_endpoint)

        const apiBase = String(process.env.ABDUL_API_URL || '').trim().replace(/\/+$/, '')
        const apiKey = String(process.env.ABDUL_API_KEY || '').trim()
        if (apiBase) {
          try {
            const headers = { 'User-Agent': ENGINE_CONFIG.UA_POOL }
            if (apiKey) headers['x-api-key'] = apiKey
            const r = await axios.get(`${apiBase}/api/googlesearch`, {
              params: { q },
              headers,
              timeout: ENGINE_CONFIG.NETWORK_TIMEOUT,
            })
            const rows = r.data?.result || r.data?.results || r.data?.data
            if (Array.isArray(rows) && rows.length) {
              return { status: true, results: mapItems(rows, 'Abdul API') }
            }
          } catch {}
        }

        const serperKey = String(process.env.SERPER_API_KEY || '').trim()
        if (serperKey) {
          try {
            const r = await axios.post(
              'https://google.serper.dev/search',
              { q, num: 10 },
              {
                headers: {
                  'X-API-KEY': serperKey,
                  'Content-Type': 'application/json',
                  'User-Agent': ENGINE_CONFIG.UA_POOL,
                },
                timeout: ENGINE_CONFIG.NETWORK_TIMEOUT,
              }
            )
            if (Array.isArray(r.data?.organic) && r.data.organic.length) {
              return { status: true, results: mapItems(r.data.organic, 'Serper') }
            }
          } catch {}
        }

        try {
          const r = await axios.get('https://html.duckduckgo.com/html/', {
            params: { q },
            headers: { 'User-Agent': ENGINE_CONFIG.UA_POOL },
            timeout: ENGINE_CONFIG.NETWORK_TIMEOUT,
          })
          const $ = cheerio.load(r.data)
          const ddgRows = $('.result').toArray().slice(0, 10).map((el) => {
            const a = $(el).find('.result__a')
            const rawHref = a.attr('href') || ''
            const m = rawHref.match(/uddg=([^&]+)/)
            let link = rawHref
            if (m) { try { link = decodeURIComponent(m[1]) } catch {} }
            return {
              title: a.text().trim(),
              link,
              snippet: $(el).find('.result__snippet').text().trim(),
            }
          }).filter(x => x.title && x.link)
          if (ddgRows.length) {
            return { status: true, results: mapItems(ddgRows, 'DuckDuckGo') }
          }
        } catch {}

        const kernel = new GoogleScraperKernel()
        return kernel.executeQueryPipeline(q)
      }

      const __default = GoogleSearch
      return { GoogleSearch, default: __default }
    }
}

const feature = async ({ rbG, rbLib }) => {
  const { GoogleSearch } = (await rbLib('google'))

  const handler = async (m, { text, reply, usedPrefix, command }) => {
    if (!text) {
      return reply(`🔍 *GOOGLE Talash*\n\nPencarian maloomat & News Google.\n\nMisaal:\n${usedPrefix}${command} News teknologi Latest\n${usedPrefix}${command} AI Gemini`)
    }

    await m.react('⏳')

    try {
      const res = await GoogleSearch(text.trim())

      if (!res.status || !res.results || res.results.length === 0) {
        await m.react('✖️')
        return reply(`❌ Nahi mila nateeja ke liye *"${text}"*.`)
      }

      await m.react('✅')

      const items = res.results.slice(0, 10)
      let caption = `🌐 *GOOGLE Talash Nataij*\n\n`
      caption += `🔎 *Query:* ${text}\n`
      caption += `📊 *Mila:* ${res.results.length} nateeja\n\n`
      caption += `──────────────────\n\n`

      items.forEach((item, idx) => {
        caption += `*${idx + 1}. ${item.resource_title}*\n`
        if (item.origin_node) caption += ` 🏢 Source: *${item.origin_node}*\n`
        if (item.temporal_stamp) caption += `   🕒 Waqt: ${item.temporal_stamp}\n`
        caption += `   🔗 Link: ${item.resolved_endpoint}\n\n`
      })

      return reply(caption.trim())
    } catch (e) {
      await m.react('❌')
      return reply(`❌ Koi error aa gaya hai: ${e.message || String(e)}`)
    }
  }

  handler.help = ['google <query>']
  handler.tags = ['search']
  handler.command = /^(google|googlesearch|gsearch|gnews)$/i
  handler.limit = true
  handler.register = true
  return handler
}

rbRegister("search/google", feature, libs)

let handler = (m, ctx) => rbRun("search/google", m, ctx)

handler.command = ['google']
handler.help = ["google <query>", "googlesearch <query>", "gnews <query>"]
handler.tags = ['search']

export default handler
