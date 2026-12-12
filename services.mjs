import {
  transformCoinGeckoInfo, transformCoinGeckoToken, transformSolanaMint, transformTopHolders,
} from './lib.mjs';

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { /* handled below */ }
    if (!res.ok) {
      const upstream = body?.status?.error_message || body?.error?.message || body?.error;
      const err = new Error(typeof upstream === 'string' ? upstream : `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    if (!body) throw new Error('Upstream returned an empty or invalid response.');
    return body;
  } finally { clearTimeout(timer); }
}

export function coinGeckoConfig(env = process.env) {
  const plan = (env.COINGECKO_PLAN || 'demo').toLowerCase();
  const paid = ['analyst', 'lite', 'pro', 'enterprise'].includes(plan);
  return {
    plan,
    paid,
    key: env.COINGECKO_API_KEY?.trim() || null,
    base: paid ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3',
    header: paid ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key',
  };
}

async function cgGet(config, path) {
  return fetchJson(`${config.base}${path}`, {
    headers: { accept: 'application/json', [config.header]: config.key },
  });
}

/**
 * CoinGecko onchain endpoints (official docs):
 * - GET /onchain/networks/solana/tokens/{address}?include=top_pools
 * - GET /onchain/networks/solana/tokens/{address}/info
 * - GET /onchain/networks/solana/tokens/{address}/top_holders (Analyst plan and above)
 */
export async function fetchCoinGecko(address, env = process.env) {
  const config = coinGeckoConfig(env);
  if (!config.key) {
    return {
      status: 'not_configured', plan: config.plan, market: null, info: null, topHolders: null,
      message: 'CoinGecko API key is not configured on the server yet. Solana RPC checks below are still live.',
    };
  }
  const encoded = encodeURIComponent(address);
  const jobs = [
    cgGet(config, `/onchain/networks/solana/tokens/${encoded}?include=top_pools`),
    cgGet(config, `/onchain/networks/solana/tokens/${encoded}/info`),
  ];
  if (config.paid) jobs.push(cgGet(config, `/onchain/networks/solana/tokens/${encoded}/top_holders?holders=10`));
  const [tokenRes, infoRes, holdersRes] = await Promise.allSettled(jobs);
  const errors = [];
  const pick = (res, label, transform) => {
    if (res?.status === 'fulfilled') return transform(res.value);
    if (res) errors.push(`${label}: ${res.reason?.message || 'unavailable'}`);
    return null;
  };
  const market = pick(tokenRes, 'Token data', transformCoinGeckoToken);
  const info = pick(infoRes, 'Token info', transformCoinGeckoInfo);
  const topHolders = config.paid ? pick(holdersRes, 'Top holders', transformTopHolders) : null;
  return {
    status: market || info ? 'ok' : 'error',
    plan: config.plan,
    market, info, topHolders,
    message: errors.length ? errors.join(' · ') : null,
    topHoldersNote: config.paid ? null : 'Top-holder wallets require an Analyst-or-above CoinGecko plan; holder distribution from Token Info is used when available.',
  };
}

async function rpc(rpcUrl, method, params) {
  const body = await fetchJson(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params }),
  });
  if (body.error) throw new Error(body.error.message || `Solana RPC ${method} failed`);
  return body.result;
}

/** Live Solana mainnet reads: mint account, supply, largest token accounts. */
export async function fetchSolana(address, env = process.env) {
  const rpcUrl = env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
  const [account, supply, largest] = await Promise.allSettled([
    rpc(rpcUrl, 'getAccountInfo', [address, { encoding: 'jsonParsed', commitment: 'confirmed' }]),
    rpc(rpcUrl, 'getTokenSupply', [address, { commitment: 'confirmed' }]),
    rpc(rpcUrl, 'getTokenLargestAccounts', [address, { commitment: 'confirmed' }]),
  ]);
  if (account.status === 'rejected') {
    return { status: 'error', message: account.reason?.message || 'Solana RPC unavailable', mint: null };
  }
  const mint = transformSolanaMint(
    account.value,
    supply.status === 'fulfilled' ? supply.value : null,
    largest.status === 'fulfilled' ? largest.value : null,
  );
  const warnings = [];
  if (supply.status === 'rejected') warnings.push(`Token supply unavailable: ${supply.reason?.message || 'RPC error'}`);
  if (largest.status === 'rejected') {
    warnings.push(`Largest token accounts unavailable (${largest.reason?.message || 'RPC error'}). Public RPC often rate-limits this call; a dedicated SOLANA_RPC_URL is recommended in production.`);
  }
  return {
    status: mint.exists ? 'ok' : 'not_found',
    rpcHost: safeHost(rpcUrl),
    mint,
    warnings,
    message: mint.exists ? null : 'No account was found for this address on Solana mainnet.',
  };
}

function safeHost(url) {
  try { return new URL(url).host; } catch { return 'custom RPC'; }
}
