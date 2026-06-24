const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const API_KEY = '44e79e6c3ef22ee917ec11ad683f3c29c6ff2cf1889ab3a0ebd1d9c3661f3010';
const API_BASE = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0';

app.use(express.static(path.join(__dirname, 'public')));

// Allow cross-origin requests from Remotion renderer (localhost:3000)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  next();
});

/**
 * Lambert Conformal Conic → KMA 5km grid (nx, ny)
 * Reference: KMA open API guide appendix
 */
function latLonToGrid(lat, lon) {
  const D = Math.PI / 180;
  const RE = 6371.00877, GRID = 5;
  const SLAT1 = 30 * D, SLAT2 = 60 * D;
  const OLON = 126 * D, OLAT = 38 * D;
  const XO = 43, YO = 136;

  const sn =
    Math.log(Math.cos(SLAT1) / Math.cos(SLAT2)) /
    Math.log(Math.tan(Math.PI / 4 + SLAT2 / 2) / Math.tan(Math.PI / 4 + SLAT1 / 2));
  const sf =
    ((RE / GRID) * Math.pow(Math.tan(Math.PI / 4 + SLAT1 / 2), sn) * Math.cos(SLAT1)) / sn;
  const ro = sf / Math.pow(Math.tan(Math.PI / 4 + OLAT / 2), sn);
  const ra = sf / Math.pow(Math.tan(Math.PI / 4 + (lat * D) / 2), sn);

  let theta = lon * D - OLON;
  if (theta > Math.PI)  theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;

  return {
    nx: Math.floor(ra * Math.sin(theta) + XO + 1.5),
    ny: Math.floor(ro - ra * Math.cos(theta) + YO + 1.5),
  };
}

/**
 * Most recent available base_date / base_time in KST.
 * Forecast is published at 02/05/08/11/14/17/20/23 KST; API data ready ~10 min later.
 */
function getBaseDateTime() {
  // Shift UTC→KST by adding 9 h, then read UTC fields to get KST values
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const h = kst.getUTCHours();
  const m = kst.getUTCMinutes();
  const t = h * 100 + m;

  const slots = [2300, 2000, 1700, 1400, 1100, 800, 500, 200];
  let baseTime = '2300';
  let baseDate = kst;

  let found = false;
  for (const slot of slots) {
    if (t >= slot + 10) {
      baseTime = String(slot).padStart(4, '0');
      found = true;
      break;
    }
  }

  // Before 02:10 KST → use previous day's 23:00
  if (!found) {
    baseDate = new Date(kst.getTime() - 86_400_000);
    baseTime = '2300';
  }

  const pad = n => String(n).padStart(2, '0');
  return {
    baseDate: `${baseDate.getUTCFullYear()}${pad(baseDate.getUTCMonth() + 1)}${pad(baseDate.getUTCDate())}`,
    baseTime,
  };
}

app.get('/api/weather', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat) || 37.5665;
    const lon = parseFloat(req.query.lon) || 126.978;
    const { nx, ny } = latLonToGrid(lat, lon);
    const { baseDate, baseTime } = getBaseDateTime();

    const qs = new URLSearchParams({
      serviceKey: API_KEY,
      pageNo: '1',
      numOfRows: '2000',
      dataType: 'JSON',
      base_date: baseDate,
      base_time: baseTime,
      nx: String(nx),
      ny: String(ny),
    });

    const url = `${API_BASE}/getVilageFcst?${qs}`;
    console.log(`[weather] ${baseDate} ${baseTime}  nx=${nx} ny=${ny}`);

    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    res.json(data);
  } catch (err) {
    console.error('[weather] error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n  🌤  주간 날씨 앱  →  http://localhost:${PORT}\n`);
});
