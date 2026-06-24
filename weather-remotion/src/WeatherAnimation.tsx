import React, { useState, useEffect } from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  spring,
  delayRender,
  continueRender,
} from 'remotion';
import './font.css';

// ─── Config ──────────────────────────────────────
export const FPS = 30;
export const TOTAL_FRAMES = 180; // 6 seconds

const FONT = "'Noto Sans KR', 'Malgun Gothic', sans-serif";
const WEATHER_API_URL = 'http://localhost:3001/api/weather';
const CARD_STAGGER = 8;
const FIRST_CARD_DELAY = 18;

// ─── Types ───────────────────────────────────────
type Condition = 'clear' | 'partly-cloudy' | 'cloudy' | 'rain' | 'snow' | 'sleet';

interface DayData {
  dateStr: string;
  dateNum: number;
  month: number;
  dow: number;
  high: number;
  low: number;
  condition: Condition;
  estimated?: boolean;
}

const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];

// ─── Fallback data (today = 2026-06-24) ──────────
const FALLBACK: DayData[] = [
  { dateStr: '20260624', dateNum: 24, month: 6, dow: 3, high: 28, low: 21, condition: 'partly-cloudy' },
  { dateStr: '20260625', dateNum: 25, month: 6, dow: 4, high: 27, low: 18, condition: 'partly-cloudy' },
  { dateStr: '20260626', dateNum: 26, month: 6, dow: 5, high: 29, low: 17, condition: 'clear' },
  { dateStr: '20260627', dateNum: 27, month: 6, dow: 6, high: 30, low: 19, condition: 'clear' },
  { dateStr: '20260628', dateNum: 28, month: 6, dow: 0, high: 30, low: 20, condition: 'partly-cloudy', estimated: true },
  { dateStr: '20260629', dateNum: 29, month: 6, dow: 1, high: 30, low: 21, condition: 'clear', estimated: true },
  { dateStr: '20260630', dateNum: 30, month: 6, dow: 2, high: 28, low: 20, condition: 'cloudy', estimated: true },
];

// ─── API parsing ─────────────────────────────────
function parseAPIResponse(data: any): DayData[] | null {
  const items = data?.response?.body?.items?.item;
  if (!Array.isArray(items) || !items.length) return null;

  const map = new Map<string, {
    tmp: { t: string; v: number }[];
    sky: { t: string; v: number }[];
    pty: { t: string; v: number }[];
    tmx: number | null;
    tmn: number | null;
  }>();

  for (const it of items) {
    const date: string = it.fcstDate;
    if (!map.has(date)) map.set(date, { tmp: [], sky: [], pty: [], tmx: null, tmn: null });
    const e = map.get(date)!;
    switch (it.category) {
      case 'TMP': e.tmp.push({ t: it.fcstTime, v: +it.fcstValue }); break;
      case 'TMX': e.tmx = +it.fcstValue; break;
      case 'TMN': e.tmn = +it.fcstValue; break;
      case 'SKY': e.sky.push({ t: it.fcstTime, v: +it.fcstValue }); break;
      case 'PTY': e.pty.push({ t: it.fcstTime, v: +it.fcstValue }); break;
    }
  }

  const result: DayData[] = [];
  for (const [date, e] of [...map.entries()].sort()) {
    const high = e.tmx ?? (e.tmp.length ? Math.max(...e.tmp.map(x => x.v)) : null);
    const low  = e.tmn ?? (e.tmp.length ? Math.min(...e.tmp.map(x => x.v)) : null);
    if (high === null || low === null) continue;
    if (e.tmx === null && e.tmn === null && e.tmp.length < 4) continue;

    const day = e.sky.filter(x => x.t >= '0900' && x.t <= '1800');
    const skyArr = day.length ? day : e.sky;
    const avgSky = skyArr.length ? Math.round(skyArr.reduce((s, x) => s + x.v, 0) / skyArr.length) : 1;
    const maxPty = e.pty.length ? Math.max(...e.pty.map(x => x.v)) : 0;

    let condition: Condition;
    if (maxPty === 3) condition = 'snow';
    else if (maxPty === 2) condition = 'sleet';
    else if (maxPty === 1 || maxPty === 4) condition = 'rain';
    else if (avgSky >= 4) condition = 'cloudy';
    else if (avgSky >= 3) condition = 'partly-cloudy';
    else condition = 'clear';

    const yr = +date.slice(0, 4), mo = +date.slice(4, 6) - 1, dy = +date.slice(6, 8);
    const d = new Date(Date.UTC(yr, mo, dy));
    result.push({
      dateStr: date,
      dateNum: dy,
      month: mo + 1,
      dow: d.getUTCDay(),
      high: Math.round(high),
      low: Math.round(low),
      condition,
    });
  }

  if (!result.length) return null;

  const pad = (n: number) => String(n).padStart(2, '0');
  while (result.length < 7) {
    const last = result[result.length - 1]!;
    const [ly, lm, ld] = [+last.dateStr.slice(0, 4), +last.dateStr.slice(4, 6) - 1, +last.dateStr.slice(6, 8)];
    const next = new Date(Date.UTC(ly, lm, ld + 1));
    const nextDate = `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
    result.push({
      dateStr: nextDate,
      dateNum: next.getUTCDate(),
      month: next.getUTCMonth() + 1,
      dow: next.getUTCDay(),
      high: last.high,
      low: last.low,
      condition: last.condition,
      estimated: true,
    });
  }
  return result.slice(0, 7);
}

// ─── Weather Icon ─────────────────────────────────
const WeatherIcon: React.FC<{ condition: Condition; size: number }> = ({ condition, size }) => {
  const cx = size / 2;
  const cy = size / 2;
  const s = size / 58; // scale factor (designed at 58px)

  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * 45) * Math.PI / 180;
    const r1 = size * 0.36, r2 = size * 0.47;
    return (
      <line key={i}
        x1={cx + Math.cos(a) * r1} y1={cy + Math.sin(a) * r1}
        x2={cx + Math.cos(a) * r2} y2={cy + Math.sin(a) * r2}
        stroke="#fbbf24" strokeWidth={size * 0.065} strokeLinecap="round"
      />
    );
  });
  const sunDisk = <circle cx={cx} cy={cy} r={size * 0.25} fill="#fbbf24" />;

  const Cloud = ({ ox = 0, oy = 0, sc = 1, color = '#d8e8f8' }) => {
    const bx = cx + ox * s, by = cy + oy * s;
    const ss = s * sc;
    return (
      <>
        <ellipse cx={bx - 10 * ss} cy={by + 3 * ss} rx={9 * ss} ry={8 * ss} fill={color} />
        <ellipse cx={bx + 2 * ss} cy={by - 4 * ss} rx={11 * ss} ry={10 * ss} fill={color} />
        <ellipse cx={bx + 13 * ss} cy={by + 3 * ss} rx={8 * ss} ry={7 * ss} fill={color} />
        <rect x={bx - 18 * ss} y={by + 3 * ss} width={38 * ss} height={8 * ss} fill={color} />
      </>
    );
  };

  const RainDrops = ({ oy = 0 }) => (
    <>
      {[[-10, 0], [-1, 5], [8, 0], [-5, 10]].map(([dx, dy], i) => (
        <line key={i}
          x1={cx + dx * s} y1={cy + (oy + dy) * s}
          x2={cx + (dx - 3.5) * s} y2={cy + (oy + dy + 10) * s}
          stroke="#60a5fa" strokeWidth={2.3 * s} strokeLinecap="round"
        />
      ))}
    </>
  );

  const SnowDots = ({ oy = 0 }) => (
    <>
      {[[-10, 3], [0, 9], [10, 3], [-5, 14]].map(([dx, dy], i) => (
        <circle key={i} cx={cx + dx * s} cy={cy + (oy + dy) * s} r={2.5 * s} fill="#bfdbfe" />
      ))}
    </>
  );

  const vb = `0 0 ${size} ${size}`;

  switch (condition) {
    case 'clear':
      return (
        <svg width={size} height={size} viewBox={vb}>
          {rays}
          {sunDisk}
        </svg>
      );

    case 'partly-cloudy':
      return (
        <svg width={size} height={size} viewBox={vb}>
          <g transform={`translate(${cx - cx * 0.85}, ${cy - cy * 0.85}) scale(0.72)`}>
            {rays}
            {sunDisk}
          </g>
          <Cloud ox={4} oy={4} sc={0.9} />
        </svg>
      );

    case 'cloudy':
      return (
        <svg width={size} height={size} viewBox={vb}>
          <Cloud />
        </svg>
      );

    case 'rain':
      return (
        <svg width={size} height={size} viewBox={vb}>
          <Cloud oy={-8} sc={0.9} />
          <RainDrops oy={10} />
        </svg>
      );

    case 'snow':
      return (
        <svg width={size} height={size} viewBox={vb}>
          <Cloud oy={-8} sc={0.9} />
          <SnowDots oy={10} />
        </svg>
      );

    case 'sleet':
      return (
        <svg width={size} height={size} viewBox={vb}>
          <Cloud oy={-8} sc={0.9} />
          <RainDrops oy={10} />
          <SnowDots oy={10} />
        </svg>
      );

    default:
      return (
        <svg width={size} height={size} viewBox={vb}>
          {rays}
          {sunDisk}
        </svg>
      );
  }
};

// ─── Single Card ──────────────────────────────────
const WeatherCard: React.FC<{ day: DayData; index: number; S: number }> = ({ day, index, S }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const delay = FIRST_CARD_DELAY + index * CARD_STAGGER;
  const cf = Math.max(0, frame - delay);

  const cardSpr = spring({
    frame: cf,
    fps,
    config: { stiffness: 120, damping: 14, mass: 0.8, overshootClamping: true },
    durationInFrames: 22,
  });

  const barSpr = spring({
    frame: Math.max(0, cf - 18),
    fps,
    config: { stiffness: 80, damping: 12, overshootClamping: true },
    durationInFrames: 28,
  });

  const opacity = cardSpr * (day.estimated ? 0.75 : 1);
  const ty = (1 - cardSpr) * 28 * S;
  const dowColor = day.dow === 0 ? '#ff6b8a' : day.dow === 6 ? '#5bbff5' : '#ffffff';

  return (
    <div
      style={{
        flex: 1,
        backgroundColor: day.estimated ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.035)',
        borderTop: `${2 * S}px ${day.estimated ? 'dashed' : 'solid'} rgba(255,255,255,${day.estimated ? 0.06 : 0.12})`,
        padding: `${14 * S}px ${4 * S}px`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        opacity,
        transform: `translateY(${ty}px)`,
      }}
    >
      {/* Date */}
      <div style={{ fontSize: 36 * S, fontWeight: 900, color: dowColor, lineHeight: 1, fontFamily: FONT }}>
        {day.dateNum}
      </div>

      {/* Day of week */}
      <div style={{
        fontSize: 11 * S,
        fontWeight: 300,
        color: 'rgba(255,255,255,0.38)',
        letterSpacing: '1px',
        marginTop: 4 * S,
        marginBottom: 8 * S,
        fontFamily: FONT,
      }}>
        {DOW_KO[day.dow]}요일
      </div>

      {/* Icon */}
      <WeatherIcon condition={day.condition} size={58 * S} />

      {/* High temp */}
      <div style={{ fontSize: 26 * S, fontWeight: 700, color: '#f59e0b', marginTop: 8 * S, lineHeight: 1.2, fontFamily: FONT }}>
        {day.high}°
      </div>

      {/* Low temp */}
      <div style={{ fontSize: 18 * S, fontWeight: 300, color: 'rgba(255,255,255,0.72)', marginTop: 2 * S, lineHeight: 1.2, fontFamily: FONT }}>
        {day.low}°
      </div>

      {/* Temperature bar */}
      <div style={{
        width: '84%',
        height: 5 * S,
        backgroundColor: 'rgba(255,255,255,0.08)',
        borderRadius: 3 * S,
        overflow: 'hidden',
        marginTop: 10 * S,
      }}>
        <div style={{
          height: '100%',
          width: `${barSpr * 100}%`,
          background: 'linear-gradient(90deg, #5bbff5, #f59e0b)',
          borderRadius: 3 * S,
        }} />
      </div>
    </div>
  );
};

// ─── Main Composition ─────────────────────────────
export const WeatherAnimation: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();

  // Scale everything from 960px reference width
  const S = width / 960;

  const [days, setDays] = useState<DayData[]>(FALLBACK);
  const [dataHandle] = useState(() => delayRender('Fetching weather data'));

  useEffect(() => {
    fetch(WEATHER_API_URL)
      .then(r => r.json())
      .then(data => {
        const parsed = parseAPIResponse(data);
        if (parsed && parsed.length > 0) setDays(parsed);
        continueRender(dataHandle);
      })
      .catch(() => continueRender(dataHandle));
  }, [dataHandle]);

  const months = [...new Set(days.map(d => d.month))];
  const monthLabel = months.length === 1
    ? `${months[0]}월`
    : `${months[0]}~${months[months.length - 1]}월`;

  // Header spring: board fades in + slides up
  const boardSpr = spring({
    frame,
    fps,
    config: { stiffness: 110, damping: 16, overshootClamping: true },
    durationInFrames: 20,
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#06101f',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: 960 * S,
          backgroundColor: '#0c1d47',
          borderRadius: 4 * S,
          overflow: 'hidden',
          opacity: boardSpr,
          transform: `translateY(${(1 - boardSpr) * 18 * S}px)`,
        }}
      >
        {/* ── Header ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14 * S,
            padding: `${11 * S}px ${22 * S}px`,
            background: 'linear-gradient(90deg, #153070 0%, #0c2253 55%, #0c1d47 100%)',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          {/* KBS badge */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              backgroundColor: '#1749a8',
              padding: `${4 * S}px ${7 * S}px`,
              borderRadius: 2 * S,
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 14 * S, fontWeight: 900, color: '#fff', letterSpacing: '0.5px', fontFamily: FONT, lineHeight: 1.1 }}>KBS</span>
            <span style={{ fontSize: 8 * S, color: 'rgba(255,255,255,0.7)', letterSpacing: '2px', fontFamily: FONT, lineHeight: 1.1 }}>WEATHER</span>
          </div>

          {/* Title */}
          <span style={{ fontSize: 26 * S, fontWeight: 900, color: '#fff', letterSpacing: '2.5px', fontFamily: FONT }}>
            주간 날씨
          </span>

          {/* Month */}
          <span style={{ fontSize: 15 * S, color: 'rgba(255,255,255,0.55)', marginLeft: 2 * S, fontFamily: FONT }}>
            {monthLabel}
          </span>

          {/* Location */}
          <div style={{ marginLeft: 'auto' }}>
            <span style={{ fontSize: 13 * S, color: 'rgba(255,255,255,0.5)', fontFamily: FONT }}>
              서울, °C
            </span>
          </div>
        </div>

        {/* ── Cards ── */}
        <div
          style={{
            display: 'flex',
            padding: `${14 * S}px ${10 * S}px ${22 * S}px`,
            gap: 7 * S,
          }}
        >
          {days.map((day, i) => (
            <WeatherCard key={day.dateStr} day={day} index={i} S={S} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
