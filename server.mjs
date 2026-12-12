import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSolanaAddress, scoreToken } from './src/lib.mjs';
import { fetchCoinGecko, fetchSolana } from './src/services.mjs';

// Minimal .env loader (no dependency). Real environment variables win.
try {
  const envText = await readFile(new URL('./.env', import.meta.url), 'utf8');
  for (const line of envText.split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
} catch { /* .env is optional */ }

const root = fileURLToPath(new URL('./public/', import.meta.url));
const port = Number(process.env.PORT || 4173);
const cache = new Map();
const CACHE_MS = 60_000;
const hits = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 30;
}

async function handleCheck(req, res, url) {
  if (rateLimited(req.socket.remoteAddress || 'unknown')) {
    return sendJson(res, 429, { error: 'Too many checks. Please wait a minute and try again.' });
  }
  const parsed = parseSolanaAddress(url.searchParams.get('mint') ?? '');
  if (!parsed.ok) return sendJson(res, 400, { error: parsed.error });
  const { address } = parsed;

  const cached = cache.get(address);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return sendJson(res, 200, { ...cached.body, cached: true });
  }

  const [solana, coinGecko] = await Promise.all([
    fetchSolana(address).catch((e) => ({ status: 'error', message: e.message, mint: null })),
    fetchCoinGecko(address).catch((e) => ({
      status: 'error', market: null, info: null, topHolders: null,
      message: `CoinGecko request failed: ${e.message}`,
    })),
  ]);

  const assessment = scoreToken({
    solana: solana.mint,
    market: coinGecko.market,
    info: coinGecko.info,
    topHolders: coinGecko.topHolders,
  });
  const body = {
    mint: address,
    checkedAt: new Date().toISOString(),
    cached: false,
    solana,
    coinGecko,
    assessment,
    disclaimer: 'Educational risk signals only — not financial advice and not a guarantee that a token is safe.',
  };
  cache.set(address, { at: Date.now(), body });
  return sendJson(res, 200, body);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        coinGeckoConfigured: Boolean(process.env.COINGECKO_API_KEY),
        coinGeckoPlan: (process.env.COINGECKO_PLAN || 'demo').toLowerCase(),
      });
    }
    if (url.pathname === '/api/check') return await handleCheck(req, res, url);
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found.' });

    const requested = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, '');
    const filePath = join(root, safePath);
    if (!filePath.startsWith(root)) { res.writeHead(403); return res.end('Forbidden'); }
    const data = await readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[extname(filePath)] || 'application/octet-stream',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'content-security-policy': "default-src 'self'; img-src 'self' https: data:; style-src 'self'; script-src 'self'; connect-src 'self'",
    });
    return res.end(data);
  } catch (error) {
    if (error?.code === 'ENOENT') { res.writeHead(404); return res.end('Not found'); }
    console.error(error);
    return sendJson(res, 500, { error: 'Something went wrong. Please try again.' });
  }
});

server.listen(port, () => {
  console.log(`Solana Token Safety Check running at http://localhost:${port}`);
  console.log(process.env.COINGECKO_API_KEY
    ? 'CoinGecko key detected (server-side only).'
    : 'No CoinGecko key configured: Solana RPC checks are live, CoinGecko section will say so honestly.');
});
