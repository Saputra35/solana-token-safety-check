import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSolanaAddress, scoreToken, transformCoinGeckoInfo,
  transformCoinGeckoToken, transformSolanaMint, transformTopHolders,
} from '../src/lib.mjs';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

test('parses valid Solana addresses and rejects invalid input', () => {
  assert.deepEqual(parseSolanaAddress(` ${USDC} `), { ok: true, address: USDC });
  assert.equal(parseSolanaAddress('').ok, false);
  assert.equal(parseSolanaAddress('0OIl-not-base58').ok, false);
  assert.equal(parseSolanaAddress('11111111111111111111111111111111').ok, true); // 32 zero bytes
  assert.equal(parseSolanaAddress('abc').ok, false);
});

test('transforms CoinGecko token data with top pools', () => {
  const market = transformCoinGeckoToken({
    data: { attributes: {
      name: 'Example', symbol: 'EX', decimals: 6, price_usd: '1.25',
      total_reserve_in_usd: '500000', volume_usd: { h24: '25000' },
      market_cap_usd: '1000000', normalized_total_supply: '800000',
    } },
    included: [{ type: 'pool', attributes: {
      address: 'pool1', name: 'EX / SOL', reserve_in_usd: '400000',
      volume_usd: { h24: '20000' }, price_change_percentage: { h24: '-5.5', h1: '1.2' },
    }, relationships: { dex: { data: { id: 'raydium' } } } }],
  });
  assert.equal(market.priceUsd, 1.25);
  assert.equal(market.liquidityUsd, 500000);
  assert.equal(market.priceChange24h, -5.5);
  assert.equal(market.topPools[0].dex, 'raydium');
});

test('transforms CoinGecko info and top holders', () => {
  const info = transformCoinGeckoInfo({ data: { attributes: {
    name: 'Example', symbol: 'EX', gt_score: 82.5, gt_verified: true,
    holders: { count: 1234, distribution_percentage: { top_10: '18.5', rest: '70' } },
    mint_authority: 'no', freeze_authority: 'no', is_honeypot: 'no',
  } } });
  assert.equal(info.holderDistribution.top10, 18.5);
  assert.equal(info.gtScore, 82.5);
  const holders = transformTopHolders({ data: { attributes: {
    last_updated_at: '2026-01-01T00:00:00Z',
    holders: [{ rank: 1, address: 'wallet', percentage: '4.5', value: '1000' }],
  } } });
  assert.equal(holders.holders[0].percentage, 4.5);
});

test('transforms Solana mint and largest-account concentration', () => {
  const mint = transformSolanaMint(
    { value: { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
      data: { parsed: { type: 'mint', info: {
        decimals: 6, supply: '1000000000', mintAuthority: null,
        freezeAuthority: 'FreezeWallet', isInitialized: true,
      } } } } },
    { value: { amount: '1000000000', decimals: 6, uiAmountString: '1000' } },
    { value: [
      { address: 'a', amount: '100000000', uiAmountString: '100' },
      { address: 'b', amount: '50000000', uiAmountString: '50' },
    ] },
  );
  assert.equal(mint.isMint, true);
  assert.equal(mint.supplyUi, 1000);
  assert.equal(mint.largestAccounts.top10Percentage, 15);
});

test('scores a revoked-authority liquid token higher than a risky token', () => {
  const safe = scoreToken({
    solana: { exists: true, isMint: true, mintAuthority: null, freezeAuthority: null,
      largestAccounts: { top10Percentage: 15 } },
    market: { liquidityUsd: 2_000_000, volume24hUsd: 200_000, priceChange24h: 3 },
    info: { gtScore: 90, isHoneypot: 'no', holderDistribution: { top10: 15 } },
    topHolders: null,
  });
  const risky = scoreToken({
    solana: { exists: true, isMint: true, mintAuthority: 'x', freezeAuthority: 'y',
      largestAccounts: { top10Percentage: 80 } },
    market: { liquidityUsd: 2_000, volume24hUsd: 50_000, priceChange24h: 120 },
    info: { gtScore: 10, isHoneypot: 'yes', holderDistribution: { top10: 80 } },
    topHolders: null,
  });
  assert.ok(safe.score >= 90);
  assert.ok(risky.score <= 15);
  assert.equal(safe.coverage, 100);
});

test('missing CoinGecko data reduces coverage instead of inventing safety', () => {
  const result = scoreToken({
    solana: { exists: true, isMint: true, mintAuthority: null, freezeAuthority: null,
      largestAccounts: { top10Percentage: 25 } },
    market: null, info: null, topHolders: null,
  });
  assert.ok(result.coverage < 60);
  assert.match(result.band, /Not enough data/);
  assert.ok(result.factors.some((f) => f.status === 'unknown'));
});
