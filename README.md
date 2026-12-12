# Solana Token Safety Check

A plain-language consumer app for people who find a Solana token on social media and want to understand the risks **before** buying.

Paste a mint address and the app combines:

- **CoinGecko onchain market + token-info data** — price, 24h change, DEX liquidity, volume, top pools, GT Score, holder count/distribution, honeypot flag, and top-holder wallets on Analyst-or-above plans.
- **Live Solana RPC reads** — mint/freeze authority, supply, decimals, token program, and largest token accounts when the RPC provider allows that call.
- **A transparent safety score** — every factor shows its points and reason. Missing data lowers *coverage*; it is never guessed or treated as safe.

> Educational risk signals only. This is not financial advice and a high score never guarantees a token is safe.

![Architecture](assets/architecture.svg)

## Why this fits “long-tail consumer apps”

Most retail users cannot interpret a mint account, a liquidity pool, or holder concentration. This app turns long-tail token data into a 10-second, mobile-friendly check with no wallet connection and no signing — useful for memecoins, community tokens, and newly launched Solana assets that may never get a full CoinGecko listing page.

## How CoinGecko API is used

The server (never the browser) calls these official CoinGecko onchain endpoints for network `solana`:

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | Price, market cap/FDV, total DEX reserve liquidity, 24h volume, top pools, pool price changes |
| `GET /onchain/networks/solana/tokens/{address}/info` | Name/symbol/image, GT Score, holder count + distribution, mint/freeze flags, honeypot flag, developer holding |
| `GET /onchain/networks/solana/tokens/{address}/top_holders?holders=10` | Top-holder wallets and share — **Analyst plan and above only** |

Plan handling:

- `COINGECKO_PLAN=demo` → `https://api.coingecko.com/api/v3` with `x-cg-demo-api-key`
- `COINGECKO_PLAN=analyst|lite|pro|enterprise` → `https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`

The API key is read only from the server environment variable `COINGECKO_API_KEY`. It is not bundled into frontend code, not returned by any API route, and must never be committed.

**No-key mode is honest:** if no key is configured, the CoinGecko panel says so explicitly and shows no invented market data. Solana RPC checks still run live, and the score is labelled partial with reduced coverage.

Market data by [CoinGecko](https://www.coingecko.com).

## How Solana is used

Read-only Solana mainnet JSON-RPC calls:

| RPC method | Used for |
|---|---|
| `getAccountInfo` (`jsonParsed`) | Verify the account is a mint; read mint authority, freeze authority, decimals, supply, owner program (SPL Token vs Token-2022) |
| `getTokenSupply` | Current supply |
| `getTokenLargestAccounts` | Largest token-account concentration fallback (includes pools/exchanges, and the UI says so) |

No wallet is connected, nothing is signed, and no transaction is sent. Set `SOLANA_RPC_URL` to a dedicated provider in production — the public endpoint rate-limits `getTokenLargestAccounts` (HTTP 429 observed during development), in which case the app shows a warning instead of hiding the gap.

## Safety score

100 = lowest observed risk. Factors: mint authority (18), freeze authority (14), DEX liquidity (20), volume/liquidity activity (10), top-10 concentration (16), 24h volatility (8), GT Score (8), honeypot flag (6).

`score = points earned ÷ points available from known data`, and `coverage` reports how much of the model had data. Below 50% coverage the verdict is “Not enough data — partial checks only.”

## Run locally

Requirements: Node.js 20+ (no npm dependencies).

```bash
cp .env.example .env
# Edit .env and add your own COINGECKO_API_KEY + COINGECKO_PLAN
npm start
# Open http://localhost:4173
```

Without a key it still runs: Solana checks are live and the CoinGecko section reports that the key is not configured.

Try the built-in examples (USDC, BONK, Wrapped SOL) or paste any Solana mint address. Deep links work too: `/?mint=<address>`.

## Test

```bash
npm run check   # syntax checks + unit tests (address parsing, transforms, scoring)
npm test
```

## Deploy

Any Node host works (Render, Railway, Fly.io, a VPS, etc.):

1. Set environment variables: `COINGECKO_API_KEY`, `COINGECKO_PLAN`, `SOLANA_RPC_URL`, `PORT`.
2. Start command: `npm start`.
3. Put it behind HTTPS. Keep the CoinGecko key only in the host’s secret/env settings.

The server includes a 60-second per-mint cache, basic per-IP rate limiting, security headers, and a strict content-security policy.

## Project structure

```text
server.mjs          HTTP server, /api/check, /api/health, static files
src/lib.mjs         Address validation, response transforms, transparent scoring
src/services.mjs    CoinGecko + Solana RPC clients (server-side keys only)
public/             Accessible mobile-first UI (no framework, no build step)
test/               node:test unit tests
docs/DEMO_SCRIPT.md ≤3-minute demo video script
assets/             Architecture diagram + screenshots
```

## Limitations

- Holder distribution from CoinGecko is labelled Beta by CoinGecko; coverage/freshness can vary.
- Largest Solana token accounts include DEX pools, treasuries, and exchanges — concentration is a signal, not proof of one person controlling supply.
- Liquidity can be pulled after a check; authority revocation does not prevent rugs, copycat tokens, or market losses.
- Regulated/stablecoin issuers may intentionally retain mint/freeze authority; context still matters.
- Top-holder wallets require an Analyst-or-above CoinGecko plan.

## Screenshots

Local captures (the result capture intentionally shows honest no-key mode; replace it with a keyed, deployed capture before submitting):

![Home](assets/screenshot-home.png)

![Result in no-key mode](assets/screenshot-result-no-key.png)

![Mobile](assets/screenshot-mobile.png)

## License

MIT — see `LICENSE`. Token data remains subject to CoinGecko’s API terms and attribution requirements.
