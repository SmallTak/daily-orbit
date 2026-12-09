import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import {
  GATE_R,
  MAX_LAUNCHES,
  MAX_POWER,
  MIN_POWER,
  PREVIEW_SECONDS,
  PROBE_R,
  WORLD_H,
  WORLD_W,
  mulberry32,
  simulate,
  type Level,
  type SimResult,
} from '../shared/physics';
import type { InitResponse } from '../shared/api';

// ---------- 本地存档:连胜与今日成绩 ----------
type SavedResult = { launchesUsed: number; gotShard: boolean; won: boolean };
type SaveData = {
  lastPlayedDate: string;
  streak: number;
  results: Record<string, SavedResult>;
};
const SAVE_KEY = 'daily-orbit:v1';
const loadSave = (): SaveData => {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw) as SaveData;
  } catch {
    // 忽略损坏的存档
  }
  return { lastPlayedDate: '', streak: 0, results: {} };
};
const storeSave = (s: SaveData) => {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // 隐私模式等情况下静默失败
  }
};

type Phase = 'loading' | 'aim' | 'flying' | 'done';
type Flight = { points: { x: number; y: number }[]; result: SimResult };

// 星空:按日期种子生成,每天同一片星空
const makeStars = (seed: number) => {
  const rnd = mulberry32(seed);
  return Array.from({ length: 110 }, () => ({
    x: rnd() * WORLD_W,
    y: rnd() * WORLD_H,
    r: 0.6 + rnd() * 1.6,
    tw: rnd() * Math.PI * 2,
    warm: rnd() < 0.25,
  }));
};

export const App = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const [init, setInit] = useState<InitResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [phase, setPhase] = useState<Phase>('loading');
  const [angle, setAngle] = useState(12);
  const [power, setPower] = useState(320);
  const [launchesLeft, setLaunchesLeft] = useState(MAX_LAUNCHES);
  const [launchesUsed, setLaunchesUsed] = useState(0);
  const [gotShard, setGotShard] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number }[] | null>(null);
  const [probePos, setProbePos] = useState<{ x: number; y: number } | null>(null);
  const [save, setSave] = useState<SaveData>(loadSave);
  const [practice, setPractice] = useState(false);
  const [solvers, setSolvers] = useState(0);
  const [distribution, setDistribution] = useState<
    { launches: number; count: number }[]
  >([]);
  const [showHelp, setShowHelp] = useState(false);
  const [countdown, setCountdown] = useState('');
  const dragRef = useRef(false);
  const stateRef = useRef({ angle, power, phase, launchesLeft });
  stateRef.current = { angle, power, phase, launchesLeft };

  const level: Level | null = init?.level ?? null;
  const stars = useMemo(
    () => (level ? makeStars(level.dayNumber * 7919 + 13) : []),
    [level]
  );
  const todayResult = init ? save.results[init.date] : undefined;
  const alreadyPlayed = !!todayResult && !practice;

  // ---------- 取今日关卡 ----------
  useEffect(() => {
    let cancelled = false;
    fetch('/api/init')
      .then((r) => r.json())
      .then((data: InitResponse) => {
        if (cancelled) return;
        setInit(data);
        setSolvers(data.stats.solvers);
        setDistribution(data.stats.distribution);
        const played = loadSave().results[data.date];
        setPhase(played ? 'done' : 'aim');
        if (played) {
          setLaunchesUsed(played.launchesUsed);
          setGotShard(played.gotShard);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('Could not load today’s orbit. Pull to retry.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- 明日倒计时(UTC 午夜) ----------
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
      const s = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
      const h = String(Math.floor(s / 3600)).padStart(2, '0');
      const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
      const sec = String(s % 60).padStart(2, '0');
      setCountdown(`${h}:${m}:${sec}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  // ---------- 画布渲染 ----------
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !level) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const sx = canvas.width / WORLD_W;
    const sy = canvas.height / WORLD_H;
    const t = performance.now() / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 背景:深空 + 星云
    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, '#070b1d');
    bg.addColorStop(0.6, '#0b1030');
    bg.addColorStop(1, '#120e2a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const neb = ctx.createRadialGradient(
      canvas.width * 0.78, canvas.height * 0.2, 0,
      canvas.width * 0.78, canvas.height * 0.2, canvas.width * 0.45
    );
    neb.addColorStop(0, 'rgba(88, 60, 180, 0.20)');
    neb.addColorStop(1, 'rgba(88, 60, 180, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 星星(闪烁)
    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + s.tw));
      ctx.globalAlpha = a;
      ctx.fillStyle = s.warm ? '#ffd9a0' : '#dfe8ff';
      ctx.beginPath();
      ctx.arc(s.x * sx, s.y * sy, s.r * ((sx + sy) / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 上一发残影(淡蓝虚线,帮助复盘)
    if (ghost && ghost.length > 1) {
      ctx.strokeStyle = 'rgba(125, 180, 255, 0.35)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.setLineDash([2 * dpr, 7 * dpr]);
      ctx.beginPath();
      ghost.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x * sx, p.y * sy);
        else ctx.lineTo(p.x * sx, p.y * sy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 行星
    for (const p of level.planets) {
      const px = p.x * sx;
      const py = p.y * sy;
      const pr = p.r * ((sx + sy) / 2);
      if (p.ring) {
        ctx.strokeStyle = 'rgba(220, 225, 255, 0.55)';
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 1.7, pr * 0.5, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(
        px - pr * 0.35, py - pr * 0.4, pr * 0.1, px, py, pr
      );
      g.addColorStop(0, `hsl(${p.hue} 65% 68%)`);
      g.addColorStop(0.55, `hsl(${p.hue} 55% 42%)`);
      g.addColorStop(1, `hsl(${p.hue} 60% 22%)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      // 引力范围提示(极淡)
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.arc(px, py, pr * 2.1, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 星尘碎片(金色四角星,脉冲)
    const sh = level.shard;
    const pulse = 1 + 0.18 * Math.sin(t * 3);
    ctx.save();
    ctx.translate(sh.x * sx, sh.y * sy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffd166';
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 12 * dpr;
    ctx.beginPath();
    const R = 9 * dpr;
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 === 0 ? R : R * 0.38;
      const aa = (i * Math.PI) / 4 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
      else ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.shadowBlur = 0;

    // 跃迁门:旋转虚线环 + 光晕
    const gx = level.gate.x * sx;
    const gy = level.gate.y * sy;
    const gr = GATE_R * ((sx + sy) / 2);
    const glow = ctx.createRadialGradient(gx, gy, gr * 0.2, gx, gy, gr * 1.8);
    glow.addColorStop(0, 'rgba(45, 212, 191, 0.35)');
    glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy, gr * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 3 * dpr;
    ctx.setLineDash([10 * dpr, 8 * dpr]);
    ctx.lineDashOffset = -t * 22;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2dd4bf';
    ctx.font = `600 ${11 * dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('GATE', gx, gy + gr + 16 * dpr);

    // 发射台
    const lx = level.pad.x * sx;
    const ly = level.pad.y * sy;
    ctx.fillStyle = '#f4f6ff';
    ctx.beginPath();
    ctx.arc(lx, ly, 7 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffb454';
    ctx.lineWidth = 2.5 * dpr;
    ctx.beginPath();
    ctx.moveTo(lx - 16 * dpr, ly + 12 * dpr);
    ctx.lineTo(lx + 16 * dpr, ly + 12 * dpr);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,246,255,0.75)';
    ctx.font = `600 ${10 * dpr}px system-ui, sans-serif`;
    ctx.fillText('LAUNCH', lx, ly + 28 * dpr);

    // 瞄准:方向箭头 + 1.6 秒预览(虚线)
    if (phase === 'aim' && !alreadyPlayed) {
      const rad = (angle * Math.PI) / 180;
      const arrowLen = 34 + ((power - MIN_POWER) / (MAX_POWER - MIN_POWER)) * 46;
      ctx.strokeStyle = '#ffb454';
      ctx.lineWidth = 3 * dpr;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(rad) * arrowLen * sx, ly + Math.sin(rad) * arrowLen * sy);
      ctx.stroke();
      // 箭头
      const ax = lx + Math.cos(rad) * arrowLen * sx;
      const ay = ly + Math.sin(rad) * arrowLen * sy;
      ctx.fillStyle = '#ffb454';
      ctx.beginPath();
      ctx.moveTo(ax + Math.cos(rad) * 9 * dpr, ay + Math.sin(rad) * 9 * dpr);
      ctx.lineTo(ax + Math.cos(rad + 2.5) * 8 * dpr, ay + Math.sin(rad + 2.5) * 8 * dpr);
      ctx.lineTo(ax + Math.cos(rad - 2.5) * 8 * dpr, ay + Math.sin(rad - 2.5) * 8 * dpr);
      ctx.closePath();
      ctx.fill();
      const preview = simulate(level, angle, power, 4, PREVIEW_SECONDS);
      ctx.fillStyle = 'rgba(255, 180, 84, 0.85)';
      preview.points.forEach((p, i) => {
        if (i % 2 === 0) {
          ctx.beginPath();
          ctx.arc(p.x * sx, p.y * sy, 2.2 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    // 飞行中的探针 + 轨迹
    if (flight && probePos) {
      ctx.strokeStyle = 'rgba(255, 180, 84, 0.9)';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      const upto = flight.points.findIndex(
        (p) => Math.abs(p.x - probePos.x) < 0.01 && Math.abs(p.y - probePos.y) < 0.01
      );
      const trail = upto > 0 ? flight.points.slice(0, upto + 1) : flight.points;
      trail.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x * sx, p.y * sy);
        else ctx.lineTo(p.x * sx, p.y * sy);
      });
      ctx.stroke();
    }
    if (probePos) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffb454';
      ctx.shadowBlur = 10 * dpr;
      ctx.beginPath();
      ctx.arc(probePos.x * sx, probePos.y * sy, PROBE_R * ((sx + sy) / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }, [level, stars, angle, power, phase, flight, probePos, ghost, alreadyPlayed]);

  // 渲染循环:飞行时逐帧推进,平时只在状态变化时重绘
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  // ---------- 发射 ----------
  const launch = useCallback(() => {
    if (!level || stateRef.current.phase !== 'aim' || stateRef.current.launchesLeft <= 0) return;
    const { angle: a, power: p } = stateRef.current;
    const result = simulate(level, a, p);
    setPhase('flying');
    setFlight({ points: result.points, result });
    setProbePos({ x: level.pad.x, y: level.pad.y });
    const total = result.points.length;
    const start = performance.now();
    const step = (now: number) => {
      const elapsed = now - start;
      // 采样点每 1/60 秒一个,按真实时间播放
      const idx = Math.min(total - 1, Math.floor(elapsed / (1000 / 60)));
      setProbePos(result.points[idx] ?? level.pad);
      if (idx < total - 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        // 落点结算
        setGhost(result.points);
        setLaunchesUsed((u) => u + 1);
        setLaunchesLeft((l) => l - 1);
        if (result.shardCollected) setGotShard(true);
        const won = result.outcome === 'win';
        const left = stateRef.current.launchesLeft - 1;
        if (won || left <= 0) {
          finishDay(won, result.shardCollected);
        } else {
          setPhase('aim');
        }
      }
    };
    animRef.current = requestAnimationFrame(step);
  }, [level]);

  // 结算:只在正式模式记成绩与连胜;练习模式不记
  const finishDay = (won: boolean, shard: boolean) => {
    if (!init) return;
    setPhase('done');
    if (practice) return;
    const used = launchesUsed + 1;
    const prev = loadSave();
    const yesterday = new Date(`${init.date}T00:00:00.000Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const yStr = yesterday.toISOString().slice(0, 10);
    const streak =
      won && prev.lastPlayedDate === yStr
        ? prev.streak + 1
        : won
          ? 1
          : prev.streak;
    const next: SaveData = {
      lastPlayedDate: init.date,
      streak,
      results: {
        ...prev.results,
        [init.date]: { launchesUsed: used, gotShard: shard || gotShard, won },
      },
    };
    setSave(next);
    storeSave(next);
    if (won) {
      fetch('/api/result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ launchesUsed: used, gotShard: shard || gotShard }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.stats) {
            setSolvers(d.stats.solvers);
            setDistribution(d.stats.distribution);
          }
        })
        .catch(() => undefined);
    }
  };

  useEffect(() => () => cancelAnimationFrame(animRef.current), []);

  // ---------- 指针瞄准 ----------
  const aimFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !level) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WORLD_W;
    const y = ((e.clientY - rect.top) / rect.height) * WORLD_H;
    const dx = x - level.pad.x;
    const dy = y - level.pad.y;
    if (Math.hypot(dx, dy) < 12) return;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    setAngle(Math.round(((deg + 360) % 360) * 10) / 10);
    setPower(
      Math.round(
        Math.min(MAX_POWER, Math.max(MIN_POWER, MIN_POWER + Math.hypot(dx, dy) * 0.9))
      )
    );
  };

  // ---------- 键盘瞄准 ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'aim') return;
      if (e.key === 'ArrowLeft') setAngle((a) => (a - (e.shiftKey ? 5 : 1) + 360) % 360);
      if (e.key === 'ArrowRight') setAngle((a) => (a + (e.shiftKey ? 5 : 1)) % 360);
      if (e.key === 'ArrowUp') setPower((p) => Math.min(MAX_POWER, p + 10));
      if (e.key === 'ArrowDown') setPower((p) => Math.max(MIN_POWER, p - 10));
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        launch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [launch]);

  // ---------- 分享 ----------
  const shareText = () => {
    if (!init) return '';
    const r = save.results[init.date];
    const dateLabel = new Date(`${init.date}T00:00:00.000Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const mark = r?.won ? '✅' : '❌';
    const tries = r ? '🚀'.repeat(r.launchesUsed) + (r.won ? '' : '💥') : '';
    return [
      `Daily Orbit #${init.dayNumber} 🛰️ — ${dateLabel}`,
      `${mark} ${tries}${r?.gotShard ? ' ⭐ shard!' : ''}`,
      `🔥 streak ${save.streak}`,
      `Can you slingshot it in one?`,
    ].join('\n');
  };
  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText());
      showToast('Result copied — paste it in the comments!');
    } catch {
      showToast('Copy failed — long-press the result to copy.');
    }
  };

  // ---------- 渲染 ----------
  if (loadError) {
    return (
      <div className="orbit-root">
        <p className="orbit-error">{loadError}</p>
      </div>
    );
  }
  if (!init || !level) {
    return (
      <div className="orbit-root">
        <p className="orbit-loading">Charting today’s orbit…</p>
      </div>
    );
  }

  const dateLabel = new Date(`${init.date}T00:00:00.000Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const result = save.results[init.date];
  const won = result?.won ?? false;
  const maxDist = Math.max(1, ...distribution.map((d) => d.count));

  return (
    <div className="orbit-root">
      <header className="orbit-header">
        <div>
          <h1 className="orbit-title">DAILY ORBIT</h1>
          <p className="orbit-sub">
            {dateLabel} · Day #{init.dayNumber} · {level.planets.length} planets
          </p>
        </div>
        <div className="orbit-streak" title="Consecutive days solved">
          🔥 {save.streak}
        </div>
      </header>

      <div className="orbit-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="orbit-canvas"
          role="img"
          aria-label="Star system. Drag from the launch pad to aim, then launch the probe into the gate."
          onPointerDown={(e) => {
            if (phase !== 'aim' || alreadyPlayed) return;
            dragRef.current = true;
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            aimFromPointer(e);
          }}
          onPointerMove={(e) => {
            if (dragRef.current && phase === 'aim' && !alreadyPlayed) aimFromPointer(e);
          }}
          onPointerUp={() => {
            dragRef.current = false;
          }}
        />
        {phase === 'flying' && <div className="orbit-flying">probe away…</div>}
      </div>

      {phase !== 'done' && !alreadyPlayed && (
        <section className="orbit-controls" aria-label="Launch controls">
          <div className="orbit-readout">
            <span>
              Angle <b>{angle.toFixed(0)}°</b>
            </span>
            <span>
              Power <b>{power}</b>
            </span>
            <span className="orbit-launches" aria-label={`${launchesLeft} launches left`}>
              {Array.from({ length: MAX_LAUNCHES }, (_, i) => (
                <span key={i} className={i < launchesLeft ? 'pip on' : 'pip'}>
                  ●
                </span>
              ))}
              <span className="orbit-launches-label">launches left</span>
            </span>
          </div>
          <div className="orbit-sliders">
            <label>
              Angle
              <input
                type="range"
                min={0}
                max={359}
                step={1}
                value={Math.round(angle)}
                onChange={(e) => setAngle(Number(e.target.value))}
                aria-label="Launch angle"
              />
            </label>
            <label>
              Power
              <input
                type="range"
                min={MIN_POWER}
                max={MAX_POWER}
                step={5}
                value={power}
                onChange={(e) => setPower(Number(e.target.value))}
                aria-label="Launch power"
              />
            </label>
          </div>
          <div className="orbit-buttons">
            <button className="orbit-launch" onClick={launch} disabled={phase !== 'aim'}>
              🚀 Launch
            </button>
            <button
              className="orbit-ghost-btn"
              onClick={() => {
                setAngle(12);
                setPower(320);
              }}
            >
              Reset aim
            </button>
            <button
              className="orbit-ghost-btn"
              onClick={() => setShowHelp((v) => !v)}
              aria-expanded={showHelp}
            >
              How to play
            </button>
          </div>
          <p className="orbit-hint">
            Drag from the launch pad to aim — the dotted line shows the first
            1.6&nbsp;s. Gravity bends the rest. Thread the probe through the
            glowing gate. 3 launches a day. Grab the ⭐ shard for bonus glory.
          </p>
          {showHelp && (
            <div className="orbit-help">
              <p>
                <b>Goal:</b> slingshot your probe into the teal gate. Planets
                pull it off course — use their gravity to bend around them.
              </p>
              <p>
                <b>Controls:</b> drag on the star chart, use the sliders, or
                arrow keys (← → angle, ↑ ↓ power, Space to launch).
              </p>
              <p>
                <b>Daily loop:</b> a new star system every day at midnight UTC.
                Solve it to keep your streak alive. Your last flight stays on
                the chart as a faint trail so you can adjust.
              </p>
            </div>
          )}
        </section>
      )}

      {(phase === 'done' || alreadyPlayed) && result && (
        <section className="orbit-result" aria-live="polite">
          <h2>{won ? '🛰️ Orbit complete!' : '💥 Lost in deep space'}</h2>
          <p className="orbit-result-line">
            {won
              ? `Solved in ${result.launchesUsed} launch${result.launchesUsed > 1 ? 'es' : ''} — ${
                  result.launchesUsed === 1 ? 'a hole in one!' : 'nice flying.'
                }`
              : `Out of launches. The gate is still out there — come back tomorrow.`}
            {result.gotShard ? ' ⭐ You grabbed the stardust shard!' : ''}
          </p>
          <div className="orbit-stats">
            <div>
              <b>{solvers}</b>
              <span>solved today</span>
            </div>
            <div>
              <b>🔥 {save.streak}</b>
              <span>day streak</span>
            </div>
            <div>
              <b>{countdown}</b>
              <span>until next orbit</span>
            </div>
          </div>
          {distribution.some((d) => d.count > 0) && (
            <div className="orbit-dist">
              {distribution.map((d) => (
                <div key={d.launches} className="orbit-dist-row">
                  <span>{d.launches} 🚀</span>
                  <div className="orbit-dist-bar">
                    <div
                      style={{ width: `${Math.round((d.count / maxDist) * 100)}%` }}
                    />
                  </div>
                  <span>{d.count}</span>
                </div>
              ))}
            </div>
          )}
          <div className="orbit-buttons">
            <button className="orbit-launch" onClick={copyShare}>
              📋 Copy result
            </button>
            <button
              className="orbit-ghost-btn"
              onClick={() => {
                setPractice(true);
                setPhase('aim');
                setLaunchesLeft(MAX_LAUNCHES);
                setLaunchesUsed(0);
                setGotShard(false);
                setGhost(null);
                setProbePos(null);
                setFlight(null);
              }}
            >
              Practice flight
            </button>
          </div>
          {practice && (
            <p className="orbit-hint">
              Practice mode — flying again won’t change today’s result or streak.
            </p>
          )}
          <p className="orbit-hint">
            Paste your result in the comments and compare lines with everyone else.
          </p>
        </section>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
