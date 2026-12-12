import { parseSolanaAddress, scoreToken } from '../lib.mjs';
import { fetchCoinGecko, fetchSolana } from '../services.mjs';

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  const parsed = parseSolanaAddress(req.query?.mint ?? '');
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });
  const { address } = parsed;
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
  return res.status(200).json({
    mint: address,
    checkedAt: new Date().toISOString(),
    cached: false,
    solana,
    coinGecko,
    assessment,
    disclaimer: 'Educational risk signals only — not financial advice and not a guarantee that a token is safe.',
  });
}
2
