const fs = require('fs');
const path = require('path');

const prices = JSON.parse(fs.readFileSync('data/connectors/bloomberg/prices.json', 'utf-8'));
const chartsDir = 'public/charts';

// Combine monthly + daily into a single series per ticker
const allDates = [...prices.monthly.dates, ...prices.daily.dates];
const tickers = Object.keys(prices.monthly).filter(k => k !== 'dates');

function normalize(arr) {
  const base = arr[0];
  return arr.map(v => ((v - base) / base) * 100);
}

function makeSVG(ticker, tickerPrices, spyPrices, dates) {
  const w = 640, h = 280, pad = { top: 30, right: 80, bottom: 40, left: 55 };
  const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;

  const tNorm = normalize(tickerPrices);
  const sNorm = normalize(spyPrices);
  const all = [...tNorm, ...sNorm];
  const minY = Math.min(...all) - 5, maxY = Math.max(...all) + 5;

  function x(i) { return pad.left + (i / (dates.length - 1)) * cw; }
  function y(v) { return pad.top + ch - ((v - minY) / (maxY - minY)) * ch; }

  function polyline(data, color) {
    const pts = data.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  // Grid lines
  const gridLines = [];
  const step = Math.ceil((maxY - minY) / 5);
  for (let v = Math.ceil(minY / step) * step; v <= maxY; v += step) {
    const yPos = y(v).toFixed(1);
    gridLines.push(`<line x1="${pad.left}" y1="${yPos}" x2="${w - pad.right}" y2="${yPos}" stroke="#2a2d36" stroke-width="0.5"/>`);
    gridLines.push(`<text x="${pad.left - 8}" y="${yPos}" text-anchor="end" fill="#7c7e85" font-size="10" dy="3">${v > 0 ? '+' : ''}${v.toFixed(0)}%</text>`);
  }

  // Date labels (show ~5)
  const dateLabels = [];
  const labelInterval = Math.floor(dates.length / 5);
  for (let i = 0; i < dates.length; i += labelInterval) {
    const d = new Date(dates[i]);
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    dateLabels.push(`<text x="${x(i).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="#7c7e85" font-size="10">${label}</text>`);
  }

  // Current values
  const tCurrent = tNorm[tNorm.length - 1];
  const sCurrent = sNorm[sNorm.length - 1];
  const lastPrice = tickerPrices[tickerPrices.length - 1];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#13141a" rx="8"/>
  <text x="${pad.left}" y="20" fill="#e8e9ed" font-size="14" font-weight="600" font-family="system-ui">${ticker} — $${lastPrice.toFixed(2)}</text>
  <text x="${w - pad.right}" y="20" text-anchor="end" fill="#7c7e85" font-size="10" font-family="system-ui">12-Month vs S&amp;P 500</text>
  ${gridLines.join('\n  ')}
  ${polyline(sNorm, '#4a4d56')}
  ${polyline(tNorm, '#6366f1')}
  <circle cx="${x(dates.length - 1).toFixed(1)}" cy="${y(tCurrent).toFixed(1)}" r="3" fill="#6366f1"/>
  <circle cx="${x(dates.length - 1).toFixed(1)}" cy="${y(sCurrent).toFixed(1)}" r="3" fill="#4a4d56"/>
  <text x="${w - pad.right + 8}" y="${y(tCurrent).toFixed(1)}" fill="#6366f1" font-size="10" dy="3" font-weight="600">${tCurrent > 0 ? '+' : ''}${tCurrent.toFixed(1)}%</text>
  <text x="${w - pad.right + 8}" y="${y(sCurrent).toFixed(1)}" fill="#7c7e85" font-size="10" dy="3">SPY ${sCurrent > 0 ? '+' : ''}${sCurrent.toFixed(1)}%</text>
  ${dateLabels.join('\n  ')}
</svg>`;
}

tickers.forEach(ticker => {
  if (ticker === 'SPY') return;
  const tickerMonthly = prices.monthly[ticker];
  const tickerDaily = prices.daily[ticker];
  const spyMonthly = prices.monthly['SPY'];
  const spyDaily = prices.daily['SPY'];
  
  const allTickerPrices = [...tickerMonthly, ...tickerDaily];
  const allSpyPrices = [...spyMonthly, ...spyDaily];

  const svg = makeSVG(ticker, allTickerPrices, allSpyPrices, allDates);
  fs.writeFileSync(path.join(chartsDir, `${ticker}.svg`), svg);
  console.log(`Generated ${ticker}.svg`);
});

// Also generate SPY standalone
const spyAll = [...prices.monthly['SPY'], ...prices.daily['SPY']];
const spyNorm = normalize(spyAll);
const w = 640, h = 280, pad = { top: 30, right: 80, bottom: 40, left: 55 };
const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
const minY = Math.min(...spyNorm) - 5, maxY = Math.max(...spyNorm) + 5;
function x(i) { return pad.left + (i / (allDates.length - 1)) * cw; }
function y(v) { return pad.top + ch - ((v - minY) / (maxY - minY)) * ch; }
const pts = spyNorm.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
const spySVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="#13141a" rx="8"/>
  <text x="${pad.left}" y="20" fill="#e8e9ed" font-size="14" font-weight="600" font-family="system-ui">S&amp;P 500 (SPY) — $${spyAll[spyAll.length-1].toFixed(2)}</text>
  <polyline points="${pts}" fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="${x(allDates.length-1).toFixed(1)}" cy="${y(spyNorm[spyNorm.length-1]).toFixed(1)}" r="3" fill="#10b981"/>
</svg>`;
fs.writeFileSync(path.join(chartsDir, 'SPY.svg'), spySVG);
console.log('Generated SPY.svg');

console.log(`\nDone! ${tickers.length} charts generated.`);
