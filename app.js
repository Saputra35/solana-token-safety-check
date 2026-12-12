const form = document.querySelector('#checker');
const input = document.querySelector('#mint');
const submit = document.querySelector('#submit');
const errorBox = document.querySelector('#form-error');
const statusBox = document.querySelector('#status');
const resultBox = document.querySelector('#result');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const usd = (v) => v === null || v === undefined ? '—'
  : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v < 0.01 ? 8 : 2 }).format(v);
const compactUsd = (v) => v === null || v === undefined ? '—'
  : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(v);
const pct = (v) => v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${Number(v).toFixed(2)}%`;
const numFmt = (v) => v === null || v === undefined ? '—'
  : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
const short = (a) => a ? `${a.slice(0, 6)}…${a.slice(-6)}` : '—';

function stat(label, value) {
  return `<div class="stat"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
}

function render(data) {
  const { assessment, coinGecko, solana } = data;
  const market = coinGecko.market;
  const info = coinGecko.info;
  const mint = solana.mint;
  const name = info?.name || market?.name || 'Unknown token';
  const symbol = info?.symbol || market?.symbol || '';
  const image = info?.imageUrl || market?.imageUrl;
  const score = assessment.score;
  const ring = score === null ? '#a9b7cc' : score >= 80 ? '#14f195' : score >= 60 ? '#7dd3fc' : score >= 40 ? '#ffb020' : '#ff5c6c';

  const factors = assessment.factors.map((f) => `
    <div class="factor">
      <div><strong>${esc(f.label)}</strong> <span class="badge ${esc(f.status)}">${esc(f.status)}</span>
      <p>${esc(f.detail)}</p></div>
      <strong>${f.points}/${f.maxPoints}</strong>
      <div class="bar" aria-hidden="true"><i style="width:${f.maxPoints ? f.points / f.maxPoints * 100 : 0}%"></i></div>
    </div>`).join('');

  const pools = market?.topPools?.length ? `
    <h3>Top DEX pools (CoinGecko)</h3>
    <table><thead><tr><th>Pool</th><th>DEX</th><th>Liquidity</th><th>24h volume</th></tr></thead>
    <tbody>${market.topPools.map((p) => `<tr><td>${esc(p.name || short(p.address))}</td><td>${esc(p.dex || '—')}</td><td>${compactUsd(p.reserveUsd)}</td><td>${compactUsd(p.volume24hUsd)}</td></tr>`).join('')}</tbody></table>` : '';

  const holders = coinGecko.topHolders?.holders?.length ? `
    <h3>Top holders (CoinGecko)</h3>
    <table><thead><tr><th>#</th><th>Wallet</th><th>Share</th><th>Value</th></tr></thead>
    <tbody>${coinGecko.topHolders.holders.map((h) => `<tr><td>${esc(h.rank)}</td><td class="mono">${esc(short(h.address))}${h.label ? ` · ${esc(h.label)}` : ''}</td><td>${h.percentage?.toFixed(2) ?? '—'}%</td><td>${compactUsd(h.valueUsd)}</td></tr>`).join('')}</tbody></table>` : '';

  const cgNotice = coinGecko.status === 'not_configured'
    ? `<p class="notice"><strong>CoinGecko is not configured on this server yet.</strong> ${esc(coinGecko.message)} Add <code>COINGECKO_API_KEY</code> to the server environment to enable price, liquidity, GT Score, and holder distribution.</p>`
    : coinGecko.message ? `<p class="notice">${esc(coinGecko.message)}</p>` : '';
  const solNotice = solana.status !== 'ok'
    ? `<p class="notice"><strong>Solana check:</strong> ${esc(solana.message || 'Unavailable')}</p>` : '';

  resultBox.innerHTML = `
    <section class="panel" aria-labelledby="result-title">
      <div class="score-grid">
        <div class="score-ring" style="background:conic-gradient(${ring} ${score ?? 0}%,#22314d 0)" role="img" aria-label="Safety score ${score ?? 'unknown'} out of 100">
          <div class="score-inner"><span class="score-num">${score ?? '?'}</span><span class="score-label">safety score / 100</span></div>
        </div>
        <div>
          <div class="token-head">
            ${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : ''}
            <div><h2 id="result-title">${esc(name)} ${symbol ? `(${esc(symbol)})` : ''}</h2>
            <div class="mono">${esc(data.mint)}</div></div>
          </div>
          <p><strong>${esc(assessment.band)}</strong> · Data coverage ${assessment.coverage}% · Checked ${new Date(data.checkedAt).toLocaleString()}${data.cached ? ' · cached' : ''}</p>
          <div class="stats">
            ${stat('Price', usd(market?.priceUsd))}
            ${stat('24h change', pct(market?.priceChange24h))}
            ${stat('DEX liquidity', compactUsd(market?.liquidityUsd))}
            ${stat('24h volume', compactUsd(market?.volume24hUsd))}
            ${stat('Market cap', compactUsd(market?.marketCapUsd))}
            ${stat('Holders', numFmt(info?.holderCount))}
            ${stat('Top 10 share', assessment.top10Percentage === null ? '—' : `${assessment.top10Percentage.toFixed(1)}%`)}
            ${stat('GT Score', info?.gtScore === null || info?.gtScore === undefined ? '—' : info.gtScore.toFixed(1))}
          </div>
        </div>
      </div>
      ${cgNotice}${solNotice}
      ${(solana.warnings || []).map((w) => `<p class="notice">${esc(w)}</p>`).join('')}
      ${assessment.coverage < 50 ? '<p class="notice"><strong>Partial score:</strong> less than half of the checks have data, so treat the number as incomplete — not as a safety verdict.</p>' : ''}
    </section>

    <section class="panel" aria-labelledby="why-title">
      <h2 id="why-title">Why this score?</h2>
      ${factors}
      <p class="hint">Score = points earned ÷ points available from known data. Unknown checks reduce coverage; they are never treated as safe.</p>
    </section>

    <section class="panel" aria-labelledby="chain-title">
      <h2 id="chain-title">Solana onchain facts</h2>
      ${mint?.exists ? `<div class="stats">
        ${stat('Program', mint.programLabel)}
        ${stat('Decimals', mint.decimals ?? '—')}
        ${stat('Supply', numFmt(mint.supplyUi))}
        ${stat('Mint authority', mint.mintAuthority ? short(mint.mintAuthority) : 'Revoked')}
        ${stat('Freeze authority', mint.freezeAuthority ? short(mint.freezeAuthority) : 'Revoked')}
        ${stat('Largest 10 accounts', mint.largestAccounts?.top10Percentage === null || mint.largestAccounts?.top10Percentage === undefined ? '—' : `${mint.largestAccounts.top10Percentage.toFixed(1)}%`)}
      </div><p class="hint">${esc(mint.largestAccounts?.note || '')} RPC: ${esc(solana.rpcHost || 'Solana mainnet')}</p>`
      : '<p>No mint account facts are available for this address.</p>'}
      ${pools}${holders}
      ${coinGecko.topHoldersNote ? `<p class="hint">${esc(coinGecko.topHoldersNote)}</p>` : ''}
    </section>

    <section class="panel">
      <h2>Before you act</h2>
      <ul>
        <li>Verify the mint address from the project’s official channels — copycat tokens reuse names and logos.</li>
        <li>Check whether liquidity is locked or burned, and who controls the largest wallets.</li>
        <li>Start with a tiny test trade if you proceed, and never risk money you cannot lose.</li>
      </ul>
      <p class="hint">${esc(data.disclaimer)} Market data by CoinGecko.</p>
    </section>`;
  resultBox.hidden = false;
  resultBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function check(mint) {
  errorBox.hidden = true;
  resultBox.hidden = true;
  statusBox.hidden = false;
  statusBox.innerHTML = '<span class="spinner" aria-hidden="true"></span>Checking Solana RPC and CoinGecko…';
  submit.disabled = true;
  try {
    const res = await fetch(`/api/check?mint=${encodeURIComponent(mint)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Check failed.');
    statusBox.hidden = true;
    render(data);
    history.replaceState(null, '', `?mint=${encodeURIComponent(mint)}`);
  } catch (error) {
    statusBox.hidden = true;
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    submit.disabled = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const mint = input.value.trim();
  if (!mint) {
    errorBox.textContent = 'Enter a Solana mint address first.';
    errorBox.hidden = false;
    input.focus();
    return;
  }
  check(mint);
});

document.querySelectorAll('[data-mint]').forEach((button) => {
  button.addEventListener('click', () => {
    input.value = button.dataset.mint;
    check(button.dataset.mint);
  });
});

const initial = new URLSearchParams(location.search).get('mint');
if (initial) { input.value = initial; check(initial); }
