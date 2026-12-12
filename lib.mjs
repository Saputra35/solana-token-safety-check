const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_INDEX = new Map([...BASE58].map((c, i) => [c, i]));

/** Decode Base58 and require a 32-byte Solana public key. */
export function parseSolanaAddress(input) {
  if (typeof input !== 'string') return { ok: false, error: 'Enter a Solana mint address.' };
  const address = input.trim();
  if (!address) return { ok: false, error: 'Enter a Solana mint address.' };
  if (address.length < 32 || address.length > 44) {
    return { ok: false, error: 'That does not look like a Solana address (expected 32–44 Base58 characters).' };
  }
  let value = 0n;
  for (const char of address) {
    const digit = BASE58_INDEX.get(char);
    if (digit === undefined) return { ok: false, error: 'Solana addresses use Base58 characters only (no 0, O, I, or l).' };
    value = value * 58n + BigInt(digit);
  }
  let bytes = 0;
  let rest = value;
  while (rest > 0n) { bytes += 1; rest >>= 8n; }
  const leadingOnes = [...address].findIndex((c) => c !== '1');
  const totalBytes = bytes + (leadingOnes === -1 ? address.length : leadingOnes);
  if (totalBytes !== 32) return { ok: false, error: 'That address does not decode to a 32-byte Solana public key.' };
  return { ok: true, address };
}

export const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function transformCoinGeckoToken(payload) {
  const a = payload?.data?.attributes;
  if (!a) return null;
  const pools = Array.isArray(payload.included)
    ? payload.included.filter((x) => x?.type === 'pool').map((p) => {
        const pa = p.attributes ?? {};
        return {
          address: pa.address ?? null,
          name: pa.name ?? null,
          dex: p.relationships?.dex?.data?.id ?? null,
          reserveUsd: num(pa.reserve_in_usd),
          volume24hUsd: num(pa.volume_usd?.h24),
          priceChange24h: num(pa.price_change_percentage?.h24),
          priceChange1h: num(pa.price_change_percentage?.h1),
          createdAt: pa.pool_created_at ?? null,
          transactions24h: pa.transactions?.h24 ?? null,
        };
      }).sort((x, y) => (y.reserveUsd ?? 0) - (x.reserveUsd ?? 0))
    : [];
  const topPool = pools[0] ?? null;
  return {
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    decimals: num(a.decimals),
    imageUrl: a.image_url ?? null,
    coinGeckoId: a.coingecko_coin_id ?? null,
    priceUsd: num(a.price_usd),
    marketCapUsd: num(a.market_cap_usd),
    fdvUsd: num(a.fdv_usd),
    liquidityUsd: num(a.total_reserve_in_usd) ?? topPool?.reserveUsd ?? null,
    volume24hUsd: num(a.volume_usd?.h24) ?? topPool?.volume24hUsd ?? null,
    priceChange24h: topPool?.priceChange24h ?? null,
    priceChange1h: topPool?.priceChange1h ?? null,
    normalizedTotalSupply: num(a.normalized_total_supply),
    lastTradeTimestamp: num(a.last_trade_timestamp),
    topPools: pools.slice(0, 3),
  };
}

export function transformCoinGeckoInfo(payload) {
  const a = payload?.data?.attributes;
  if (!a) return null;
  const dist = a.holders?.distribution_percentage ?? {};
  return {
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    imageUrl: a.image_url ?? null,
    coinGeckoId: a.coingecko_coin_id ?? null,
    websites: Array.isArray(a.websites) ? a.websites.filter(Boolean).slice(0, 3) : [],
    twitterHandle: a.twitter_handle ?? null,
    telegramHandle: a.telegram_handle ?? null,
    description: a.description ?? null,
    gtScore: num(a.gt_score),
    gtVerified: typeof a.gt_verified === 'boolean' ? a.gt_verified : null,
    holderCount: num(a.holders?.count),
    holderDistribution: {
      top10: num(dist.top_10), next10: num(dist['11_20']),
      next20: num(dist['21_40']), rest: num(dist.rest),
      lastUpdated: a.holders?.last_updated ?? null,
    },
    mintAuthorityFlag: a.mint_authority ?? null,
    freezeAuthorityFlag: a.freeze_authority ?? null,
    isHoneypot: a.is_honeypot ?? null,
    developerHoldingPercentage: num(a.developer_holding_percentage),
  };
}

export function transformTopHolders(payload) {
  const holders = payload?.data?.attributes?.holders;
  if (!Array.isArray(holders)) return null;
  return {
    lastUpdatedAt: payload.data.attributes.last_updated_at ?? null,
    holders: holders.slice(0, 10).map((h) => ({
      rank: num(h.rank), address: h.address ?? null, label: h.label ?? null,
      percentage: num(h.percentage), valueUsd: num(h.value),
      explorerUrl: h.explorer_url ?? null,
    })),
  };
}

export function transformSolanaMint(accountInfo, tokenSupply, largestAccounts) {
  const value = accountInfo?.value;
  if (!value) return { exists: false };
  const parsed = value.data?.parsed;
  const info = parsed?.info ?? {};
  const supplyRaw = tokenSupply?.value?.amount ?? info.supply ?? null;
  const decimals = num(tokenSupply?.value?.decimals ?? info.decimals);
  let supplyUi = num(tokenSupply?.value?.uiAmountString ?? tokenSupply?.value?.uiAmount);
  if (supplyUi === null && supplyRaw !== null && decimals !== null) {
    supplyUi = Number(BigInt(supplyRaw)) / 10 ** decimals;
  }
  let largest = null;
  const accounts = largestAccounts?.value;
  if (Array.isArray(accounts) && supplyRaw) {
    const supply = BigInt(supplyRaw);
    const pct = (rows) => supply === 0n ? null
      : Number(rows.reduce((sum, r) => sum + BigInt(r.amount ?? '0'), 0n) * 10000n / supply) / 100;
    largest = {
      top1Percentage: pct(accounts.slice(0, 1)),
      top10Percentage: pct(accounts.slice(0, 10)),
      accounts: accounts.slice(0, 10).map((r) => ({
        address: r.address, amountUi: num(r.uiAmountString ?? r.uiAmount),
        percentage: supply === 0n ? null : Number(BigInt(r.amount ?? '0') * 10000n / supply) / 100,
      })),
      note: 'Largest token accounts can include DEX pools, treasuries, and exchanges — not only individual holders.',
    };
  }
  return {
    exists: true,
    ownerProgram: value.owner ?? null,
    programLabel: value.owner === 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
      ? 'Token-2022' : value.owner === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
        ? 'SPL Token' : 'Other program',
    accountType: parsed?.type ?? null,
    isMint: parsed?.type === 'mint',
    decimals,
    supplyRaw: supplyRaw === null ? null : String(supplyRaw),
    supplyUi,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    isInitialized: info.isInitialized ?? null,
    largestAccounts: largest,
  };
}

const factor = (id, label, status, points, maxPoints, detail) =>
  ({ id, label, status, points, maxPoints, detail });

/**
 * Transparent safety score: 100 = lowest observed risk, 0 = highest.
 * Unknown inputs earn no points and reduce coverage instead of being guessed.
 */
export function scoreToken({ solana, market, info, topHolders }) {
  const factors = [];
  if (solana?.exists && solana.isMint) {
    factors.push(solana.mintAuthority
      ? factor('mint', 'Mint authority', 'risk', 0, 18, 'A mint authority still exists, so more tokens can be created.')
      : factor('mint', 'Mint authority', 'good', 18, 18, 'Mint authority is revoked; supply cannot be increased by a mint authority.'));
    factors.push(solana.freezeAuthority
      ? factor('freeze', 'Freeze authority', 'risk', 0, 14, 'A freeze authority exists and could freeze token accounts.')
      : factor('freeze', 'Freeze authority', 'good', 14, 14, 'Freeze authority is revoked.'));
  } else {
    factors.push(factor('mint', 'Mint authority', 'unknown', 0, 18, 'Mint account could not be verified on Solana.'));
    factors.push(factor('freeze', 'Freeze authority', 'unknown', 0, 14, 'Freeze authority could not be verified.'));
  }

  const liq = market?.liquidityUsd;
  if (liq === null || liq === undefined) {
    factors.push(factor('liquidity', 'DEX liquidity', 'unknown', 0, 20, 'CoinGecko liquidity is unavailable, so exit depth is unknown.'));
  } else if (liq >= 1_000_000) factors.push(factor('liquidity', 'DEX liquidity', 'good', 20, 20, 'At least $1M of reported DEX reserve liquidity.'));
  else if (liq >= 250_000) factors.push(factor('liquidity', 'DEX liquidity', 'ok', 16, 20, '$250k–$1M of reported DEX reserve liquidity.'));
  else if (liq >= 50_000) factors.push(factor('liquidity', 'DEX liquidity', 'caution', 10, 20, '$50k–$250k liquidity; larger trades may move the price.'));
  else if (liq >= 10_000) factors.push(factor('liquidity', 'DEX liquidity', 'risk', 5, 20, 'Only $10k–$50k liquidity; slippage and exit risk can be high.'));
  else factors.push(factor('liquidity', 'DEX liquidity', 'risk', 0, 20, 'Under $10k reported liquidity; exiting may be very difficult.'));

  const vol = market?.volume24hUsd;
  if (vol === null || vol === undefined || !liq) {
    factors.push(factor('activity', 'Trading activity', 'unknown', 0, 10, '24h volume relative to liquidity is unavailable.'));
  } else {
    const ratio = vol / liq;
    if (ratio >= 0.05 && ratio <= 3) factors.push(factor('activity', 'Trading activity', 'good', 10, 10, '24h volume looks active without dwarfing liquidity.'));
    else if (ratio > 3) factors.push(factor('activity', 'Trading activity', 'caution', 4, 10, '24h volume is more than 3× liquidity, which can signal churn or manipulation.'));
    else if (ratio >= 0.01) factors.push(factor('activity', 'Trading activity', 'ok', 7, 10, 'Some recent trading activity relative to liquidity.'));
    else factors.push(factor('activity', 'Trading activity', 'caution', 3, 10, 'Very little 24h volume relative to liquidity.'));
  }

  const top10 = info?.holderDistribution?.top10
    ?? (topHolders?.holders?.length
      ? topHolders.holders.reduce((s, h) => s + (h.percentage ?? 0), 0)
      : solana?.largestAccounts?.top10Percentage);
  const concentrationSource = info?.holderDistribution?.top10 != null
    ? 'CoinGecko holder distribution'
    : topHolders?.holders?.length ? 'CoinGecko top holders' : 'largest Solana token accounts (includes pools/exchanges)';
  if (top10 === null || top10 === undefined) {
    factors.push(factor('concentration', 'Holder concentration', 'unknown', 0, 16, 'Top-10 concentration is unavailable.'));
  } else if (top10 <= 20) factors.push(factor('concentration', 'Holder concentration', 'good', 16, 16, `Top 10 hold ${top10.toFixed(1)}% (${concentrationSource}).`));
  else if (top10 <= 35) factors.push(factor('concentration', 'Holder concentration', 'ok', 12, 16, `Top 10 hold ${top10.toFixed(1)}% (${concentrationSource}).`));
  else if (top10 <= 50) factors.push(factor('concentration', 'Holder concentration', 'caution', 7, 16, `Top 10 hold ${top10.toFixed(1)}% (${concentrationSource}); a few wallets can move the market.`));
  else factors.push(factor('concentration', 'Holder concentration', 'risk', 2, 16, `Top 10 hold ${top10.toFixed(1)}% (${concentrationSource}); concentration is very high.`));

  const change = market?.priceChange24h;
  if (change === null || change === undefined) {
    factors.push(factor('volatility', '24h price move', 'unknown', 0, 8, '24h price change is unavailable.'));
  } else if (Math.abs(change) <= 10) factors.push(factor('volatility', '24h price move', 'good', 8, 8, `Price moved ${change.toFixed(1)}% in 24h.`));
  else if (Math.abs(change) <= 30) factors.push(factor('volatility', '24h price move', 'ok', 5, 8, `Price moved ${change.toFixed(1)}% in 24h.`));
  else if (Math.abs(change) <= 70) factors.push(factor('volatility', '24h price move', 'caution', 2, 8, `Price moved ${change.toFixed(1)}% in 24h — high volatility.`));
  else factors.push(factor('volatility', '24h price move', 'risk', 0, 8, `Price moved ${change.toFixed(1)}% in 24h — extreme volatility.`));

  if (info?.gtScore === null || info?.gtScore === undefined) {
    factors.push(factor('gt', 'CoinGecko GT Score', 'unknown', 0, 8, 'GT Score is unavailable.'));
  } else {
    const pts = Math.round(Math.max(0, Math.min(100, info.gtScore)) / 100 * 8);
    factors.push(factor('gt', 'CoinGecko GT Score', pts >= 6 ? 'good' : pts >= 4 ? 'ok' : 'caution',
      pts, 8, `GT Score is ${info.gtScore.toFixed(1)}/100.`));
  }

  if (info?.isHoneypot === true || info?.isHoneypot === 'yes') {
    factors.push(factor('honeypot', 'Honeypot flag', 'risk', 0, 6, 'CoinGecko flags this token as a possible honeypot.'));
  } else if (info?.isHoneypot === false || info?.isHoneypot === 'no') {
    factors.push(factor('honeypot', 'Honeypot flag', 'good', 6, 6, 'CoinGecko does not flag this token as a honeypot.'));
  } else {
    factors.push(factor('honeypot', 'Honeypot flag', 'unknown', 0, 6, 'Honeypot status is unknown.'));
  }

  const maxPoints = factors.reduce((s, f) => s + f.maxPoints, 0);
  const knownMax = factors.filter((f) => f.status !== 'unknown').reduce((s, f) => s + f.maxPoints, 0);
  const earned = factors.reduce((s, f) => s + f.points, 0);
  const coverage = Math.round(knownMax / maxPoints * 100);
  const score = knownMax ? Math.round(earned / knownMax * 100) : null;
  const band = score === null || coverage < 50 ? 'Not enough data — partial checks only'
    : score >= 80 ? 'Lower observed risk'
    : score >= 60 ? 'Moderate risk'
    : score >= 40 ? 'High risk' : 'Very high risk';
  return { score, band, coverage, factors, top10Percentage: top10 ?? null, concentrationSource };
}
