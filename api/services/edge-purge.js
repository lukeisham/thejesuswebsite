// Drops addresses from the Cloudflare cache, so that a page that was removed or
// rewritten is not served from the old copy. services/page-sync.js calls it. The
// two values live only in the server's .env (SR-5), so a local run logs and skips.

const TIMEOUT_MS = 5000;

/**
 * Purge full page addresses. It never throws: the write that led here is stored.
 *
 * @param {string[]} urls - Full addresses, scheme and host included.
 * @returns {Promise<{ ok: boolean }>}
 */
async function purgePages(urls) {
  const zone = process.env.CLOUDFLARE_ZONE_ID;
  const token = process.env.CLOUDFLARE_PURGE_TOKEN;
  if (!zone || !token) {
    console.warn(
      "Edge purge skipped: CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN is not set.",
      urls.join(" "),
    );
    return { ok: false };
  }

  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ files: urls }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.json();
    if (!response.ok || !body.success) throw new Error(`Cloudflare answered ${response.status}`);
    return { ok: true };
  } catch (error) {
    console.error("Edge purge failed:", urls.join(" "), error.message);
    return { ok: false };
  }
}

module.exports = { purgePages };
