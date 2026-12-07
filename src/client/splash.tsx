import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { context, requestExpandedMode } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';

// 信息流内的轻量入口:只展示今日星系概览,不加载游戏画布.
// 点按后展开到完整游戏.
export const Splash = () => {
  const [summary, setSummary] = useState<{
    dayNumber: number;
    planets: number;
    date: string;
    solvers: number;
  } | null>(null);

  useEffect(() => {
    fetch('/api/init')
      .then((r) => r.json())
      .then((data: InitResponse) => {
        setSummary({
          dayNumber: data.dayNumber,
          planets: data.level.planets.length,
          date: data.date,
          solvers: data.stats.solvers,
        });
      })
      .catch(() => undefined);
  }, []);

  const dateLabel = summary
    ? new Date(`${summary.date}T00:00:00.000Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : '';

  return (
    <div className="orbit-splash">
      <div className="orbit-splash-stars" aria-hidden="true">
        <span>✦</span>
        <span>·</span>
        <span>✧</span>
        <span>·</span>
        <span>✦</span>
      </div>
      <p className="orbit-splash-kicker">A NEW STAR SYSTEM EVERY DAY</p>
      <h1 className="orbit-splash-title">DAILY ORBIT 🛰️</h1>
      <p className="orbit-splash-line">
        {summary
          ? `Day #${summary.dayNumber} · ${dateLabel} · ${summary.planets} planets pulling at your probe`
          : 'Charting today’s orbit…'}
      </p>
      <p className="orbit-splash-line orbit-splash-dim">
        Slingshot around planets, thread the glowing gate. 3 launches. One shot
        at glory.
        {summary && summary.solvers > 0 ? ` ${summary.solvers} already solved today.` : ''}
      </p>
      <button
        className="orbit-launch orbit-splash-btn"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        ▶ Play today’s orbit
      </button>
      <p className="orbit-splash-user">
        {context.username ? `Flying as u/${context.username}` : 'Fly as a guest'}
      </p>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
