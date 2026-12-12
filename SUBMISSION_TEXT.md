# Superteam submission text — siap copy-paste

Ganti bagian dalam kurung siku `[...]` dengan link aslimu sebelum submit.
Jangan pernah menempel API key CoinGecko di teks ini, di GitHub, atau di chat.

## Project name

Solana Token Safety Check

## One-line description

Paste any Solana mint address and get a plain-language safety score that explains *why* — combining CoinGecko onchain market data with live Solana RPC mint verification, no wallet connection required.

## Description (paste into the submission form)

People find Solana tokens on social media every day, but a mint address tells a normal user nothing. Is the supply controlled? Can accounts be frozen? Is there enough DEX liquidity to exit? Who holds most of the supply?

Solana Token Safety Check answers those questions in about 10 seconds. Paste a mint address (or tap a built-in example: USDC, BONK, Wrapped SOL) and the app returns a transparent 0–100 safety score where every factor shows its points and the reason behind them: mint authority, freeze authority, DEX liquidity, volume/liquidity activity, top-10 holder concentration, 24h volatility, CoinGecko GT Score, and honeypot flag.

Two design choices matter for a consumer product:

1. **Missing data lowers coverage, it never fakes safety.** If a data source is unavailable, the score is labelled partial with a coverage percentage, and below 50% coverage the verdict is "Not enough data" instead of a misleading number.
2. **No wallet, no signing, no transaction.** It is a read-only check anyone can run on mobile before buying, which is exactly when long-tail memecoins and community tokens are riskiest.

It is an educational risk signal, not financial advice, and the UI says so.

Live demo: [PASTE DEPLOYED HTTPS URL]
GitHub: [PASTE PUBLIC GITHUB REPO URL]
Demo video (≤3 min): [PASTE VIDEO LINK]

## How CoinGecko API is used

CoinGecko is the market-data core of the product. The server (never the browser) calls these official CoinGecko onchain endpoints for network `solana`, with the key read only from the server environment variable `COINGECKO_API_KEY`:

- `GET /onchain/networks/solana/tokens/{address}?include=top_pools` — price, market cap/FDV, total DEX reserve liquidity, 24h volume, top pools and pool price changes. These drive the liquidity, activity and volatility factors of the score.
- `GET /onchain/networks/solana/tokens/{address}/info` — name/symbol/image, GT Score, holder count and distribution, mint/freeze flags, honeypot flag, developer holding. These drive the GT Score, concentration and honeypot factors.
- `GET /onchain/networks/solana/tokens/{address}/top_holders?holders=10` (Analyst plan and above) — top-holder wallets and their share, shown so users can see concentration directly instead of trusting a single number.

Plan handling is explicit: `COINGECKO_PLAN=demo` uses `api.coingecko.com` with `x-cg-demo-api-key`; Analyst/Lite/Pro use `pro-api.coingecko.com` with `x-cg-pro-api-key`. If no key is configured, the CoinGecko panel says so honestly and shows no invented market data — the score drops to partial coverage.

CoinGecko attribution ("Market data by CoinGecko") is shown in the app footer and wherever CoinGecko data appears.

## How Solana is used

Solana mainnet is verified directly, read-only, over JSON-RPC — CoinGecko gives market context, Solana gives onchain truth about the mint itself:

- `getAccountInfo` (`jsonParsed`) — confirms the account is a mint and reads mint authority, freeze authority, decimals, supply, and whether the owner program is SPL Token or Token-2022.
- `getTokenSupply` — current supply.
- `getTokenLargestAccounts` — largest token-account concentration as a fallback signal, labelled in the UI as including DEX pools/exchanges so it is not mistaken for one person controlling supply.

No wallet is connected, nothing is signed, and no transaction is sent. Deep links (`/?mint=<address>`) make a check shareable, e.g. in a Telegram or X thread where a token is being promoted.

## Tech / setup

Zero-dependency Node.js 20+ app (no framework, no build step). `cp .env.example .env`, add your own `COINGECKO_API_KEY` + `COINGECKO_PLAN`, then `npm start`. Tests: `npm run check` (syntax + 6 unit tests covering address parsing, CoinGecko/RPC transforms, scoring, and missing-data coverage). The server includes a 60-second per-mint cache, per-IP rate limiting, security headers, and a strict content-security policy.

## Screenshots to upload (2–4)

1. `assets/screenshot-home.png` — homepage / paste-a-mint flow
2. Result page with real CoinGecko data after the key is configured — **recapture this; do not submit the no-key capture as the main result shot**
3. `assets/screenshot-mobile.png` — mobile view
4. `assets/architecture.svg` — how CoinGecko + Solana RPC feed the score
