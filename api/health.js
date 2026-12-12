export default function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  return res.status(200).json({
    ok: true,
    coinGeckoConfigured: Boolean(process.env.COINGECKO_API_KEY),
    coinGeckoPlan: (process.env.COINGECKO_PLAN || 'demo').toLowerCase(),
  });
}
