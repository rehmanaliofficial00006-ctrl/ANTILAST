// cr: Abdul MD
'use strict'
Object.defineProperty(exports, "__esModule", { value: true });
const __hmExports = {};
let Tools = null;
try { ({ Tools } = require("abot-scraper")); } catch {}

/**
 * Scraper Remini (Image Enhancer) - via package abot-scraper
 * Nahi zaroorat hai upload ke host external, buffer processed seedha.
 * @param {Buffer} imageBuffer - Buffer se Image jo chahte hain mein-HD-na
 * @returns {Promise<Buffer>} - Buffer Image Result HD
 */
async function remini2(imageBuffer) {
  if (!Tools) {
    throw new Error("⚠️ abot-scraper package installed nahi hai — HD ke liye .hd ya .remini istemal karein.");
  }
  const tools = new Tools();
  let result;

  // Koshish karein Remini V2 pehle, fallback ke V1 agar nakaam
  try {
    result = await tools.reminiV2(imageBuffer);
    console.log('[Remini2] Nateeja reminiV2:', JSON.stringify(result));
  } catch (err) {
    console.error('[Remini2] reminiV2 nakaam, koshish karein reminiV1:', err.message);
    try {
      result = await tools.reminiV1(imageBuffer);
      console.log('[Remini2] Nateeja reminiV1:', JSON.stringify(result));
    } catch (err2) {
      console.error('[Remini2] reminiV1 bhi nakaam:', err2.message);
      throw new Error('Process karne mein nakami hui tasveer (V1 & V2 koi baat nahi nakaam).');
    }
  }

  // Nateeja se abot-scraper sakta hai berupa Buffer seedha, ya object contains url/base64.
  // Hum handle kuch possibility Shape nateeja yahan:
  if (Buffer.isBuffer(result)) {
    return result;
  }

  if (result?.data && Buffer.isBuffer(result.data)) {
    return result.data;
  }

  const resultUrl =
    result?.result?.image_url ||
    result?.url ||
    result?.image_data ||
    result?.link;

  if (resultUrl && typeof resultUrl === 'string') {
    const axios = (await import('axios')).default;
    const { data } = await axios.get(resultUrl, { responseType: 'arraybuffer', timeout: 20000 });
    return Buffer.from(data);
  }

  throw new Error(`Format nateeja nahi recognized. Response: ${JSON.stringify(result)}`);
}
Object.defineProperty(__hmExports, "remini2", { enumerable: true, get: () => remini2 });
Object.defineProperties(exports, Object.getOwnPropertyDescriptors(__hmExports));
