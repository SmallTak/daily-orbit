// Daily Orbit — shared physics, level generation and solving.
// Pure TypeScript, zero dependencies, erasable syntax only so it can run
// under node --experimental-strip-types as well as inside Vite.
// 世界坐标: 1000 x 620 单位.探针从左侧发射台出发,受行星引力影响,
// 目标是命中每日刷新的"跃迁门"(warp gate).

export type Vec = { x: number; y: number };

export type Planet = {
  x: number;
  y: number;
  r: number;
  mass: number;
  hue: number;
  ring: boolean;
};

export type Level = {
  date: string; // YYYY-MM-DD (UTC)
  dayNumber: number; // 第几天,2026-12-08 为第 1 天
  pad: Vec;
  gate: Vec & { r: number };
  shard: Vec & { r: number };
  planets: Planet[];
  solution: { angle: number; power: number; margin: number };
  par: number; // 始终为 1: 每天都可以在一次发射内解出
};

export type SimOutcome = 'win' | 'crash' | 'lost';

export type SimResult = {
  outcome: SimOutcome;
  points: Vec[]; // 采样后的轨迹点(用于预览与动画)
  steps: number;
  shardCollected: boolean;
  end: Vec;
};

export const WORLD_W = 1000;
export const WORLD_H = 620;
export const PROBE_R = 6;
export const GATE_R = 26;
export const SHARD_R = 12;
export const MAX_LAUNCHES = 3;
export const MIN_POWER = 180;
export const MAX_POWER = 520;
// 引力常数:与质量定义配合,见 planetMass()
export const G = 1500;
export const DT = 1 / 240;
export const MAX_SIM_SECONDS = 14;

// mulberry32:体积小、可复现的伪随机数发生器
export const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// FNV-1a 哈希:把日期字符串变成稳定的 32 位种子
export const hashSeed = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

export const planetMass = (r: number): number => (r / 10) ** 2 * 40;

const dist = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot(ax - bx, ay - by);

const randRange = (rnd: () => number, min: number, max: number): number =>
  min + rnd() * (max - min);

// 模拟一次发射.与客户端预览、动画、求解器共用同一段代码,
// 保证"预览看到的轨迹 = 实际飞出的轨迹".
// maxSeconds:预览时只模拟前 1.6 秒——玩家能看到起飞方向与第一次引力弯折,
// 但看不到最终进门,靠观察与微调取胜;完整飞行仍由同一物理跑完.
export const PREVIEW_SECONDS = 1.6;
export const simulate = (
  level: Level,
  angleDeg: number,
  power: number,
  sampleEvery = 4,
  maxSeconds: number = MAX_SIM_SECONDS
): SimResult => {
  const rad = (angleDeg * Math.PI) / 180;
  let px = level.pad.x;
  let py = level.pad.y;
  let vx = Math.cos(rad) * power;
  let vy = Math.sin(rad) * power;
  const points: Vec[] = [{ x: px, y: py }];
  let shardCollected = false;
  const maxSteps = Math.floor(maxSeconds / DT);
  let steps = 0;
  let outcome: SimOutcome = 'lost';

  for (let i = 0; i < maxSteps; i++) {
    steps = i + 1;
    let ax = 0;
    let ay = 0;
    for (const p of level.planets) {
      const dx = p.x - px;
      const dy = p.y - py;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 0.001;
      const a = (G * p.mass) / d2;
      ax += (a * dx) / d;
      ay += (a * dy) / d;
    }
    vx += ax * DT;
    vy += ay * DT;
    px += vx * DT;
    py += vy * DT;

    if (i % sampleEvery === 0) points.push({ x: px, y: py });

    // 命中跃迁门
    if (dist(px, py, level.gate.x, level.gate.y) <= level.gate.r) {
      outcome = 'win';
      break;
    }
    // 拾取星尘碎片(加分项,不影响胜负)
    if (
      !shardCollected &&
      dist(px, py, level.shard.x, level.shard.y) <= level.shard.r + PROBE_R
    ) {
      shardCollected = true;
    }
    // 撞上行星
    let crashed = false;
    for (const p of level.planets) {
      if (dist(px, py, p.x, p.y) <= p.r + PROBE_R) {
        crashed = true;
        break;
      }
    }
    if (crashed) {
      outcome = 'crash';
      break;
    }
    // 飞出边界或速度失控 = 迷失深空
    if (
      px < -80 ||
      px > WORLD_W + 80 ||
      py < -80 ||
      py > WORLD_H + 80 ||
      Math.hypot(vx, vy) > 1800
    ) {
      outcome = 'lost';
      break;
    }
  }
  // 注意:不在此追加终点.采样点本身就是"每 4 步"的位置,预览与完整飞行
  // 因此严格共享前缀——预览看到什么,实际就飞什么.
  return { outcome, points, steps, shardCollected, end: { x: px, y: py } };
};

// 粗网格搜索一次发射解.返回首个"带容错"的解:
// 在 (角度 ±0.5°,力度 ±10) 的邻域内仍有多个 winning 组合,
// 保证人类玩家靠拖动微调就能命中,不是针尖解.
export const solveLevel = (
  level: Level
): { angle: number; power: number; margin: number } | null => {
  const candidates: { angle: number; power: number; margin: number }[] = [];
  for (let angle = 0; angle < 360; angle += 0.5) {
    for (let power = MIN_POWER; power <= MAX_POWER; power += 20) {
      if (simulate(level, angle, power, 8).outcome !== 'win') continue;
      // 在邻域内统计容错
      let margin = 0;
      for (const da of [-0.5, 0, 0.5]) {
        for (const dp of [-10, 0, 10]) {
          if (da === 0 && dp === 0) continue;
          if (simulate(level, angle + da, power + dp, 8).outcome === 'win') {
            margin++;
          }
        }
      }
      if (margin >= 3) candidates.push({ angle, power, margin });
    }
  }
  if (candidates.length === 0) return null;
  // 选容错最大、力度最温和的解
  candidates.sort((a, b) => b.margin - a.margin || a.power - b.power);
  return candidates[0] ?? null;
};

// 直线射击检测:从发射台朝跃迁门直线飞行是否会命中.
// 若是,则本局无需借助引力,谜题不合格,生成器会换种子重试.
const isDirectShot = (level: Level): boolean => {
  const dx = level.gate.x - level.pad.x;
  const dy = level.gate.y - level.pad.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  // 沿直线采样,看是否撞行星或提前出界
  for (let t = 0; t < len; t += 4) {
    const x = level.pad.x + ux * t;
    const y = level.pad.y + uy * t;
    for (const p of level.planets) {
      if (dist(x, y, p.x, p.y) <= p.r + PROBE_R + 6) return false;
    }
  }
  return true;
};

const buildCandidate = (date: string, dayNumber: number, salt: number): Level => {
  const rnd = mulberry32(hashSeed(`${date}#${salt}`));
  const pad: Vec = { x: 70, y: 310 };
  // 行星数量按星期轮换:2 / 3 / 4 颗,难度有起伏
  const planetCount = 2 + (dayNumber % 3);
  const planets: Planet[] = [];
  let guard = 0;
  while (planets.length < planetCount && guard++ < 500) {
    const r = randRange(rnd, 22, 46);
    const x = randRange(rnd, 260, 900);
    const y = randRange(rnd, 90, WORLD_H - 90);
    if (dist(x, y, pad.x, pad.y) < 190) continue;
    if (planets.some((p) => dist(x, y, p.x, p.y) < p.r + r + 90)) continue;
    planets.push({
      x,
      y,
      r,
      mass: planetMass(r),
      hue: Math.floor(randRange(rnd, 0, 360)),
      ring: rnd() < 0.35,
    });
  }
  // 跃迁门:放在右侧区域,离开发射台足够远
  let gate: Vec & { r: number } = { x: 920, y: 310, r: GATE_R };
  guard = 0;
  while (guard++ < 500) {
    const x = randRange(rnd, 700, 940);
    const y = randRange(rnd, 90, WORLD_H - 90);
    if (dist(x, y, pad.x, pad.y) < 430) continue;
    if (planets.some((p) => dist(x, y, p.x, p.y) < p.r + 90)) continue;
    gate = { x, y, r: GATE_R };
    break;
  }
  // 星尘碎片:放在某颗行星的背面附近,作为高风险加分项
  const anchor = planets[Math.floor(rnd() * planets.length)] ?? { x: pad.x, y: pad.y, r: 0 };
  const a = randRange(rnd, 0, Math.PI * 2);
  const shard = {
    x: Math.min(Math.max(anchor.x + Math.cos(a) * (anchor.r + 70), 60), 960),
    y: Math.min(Math.max(anchor.y + Math.sin(a) * (anchor.r + 70), 60), WORLD_H - 60),
    r: SHARD_R,
  };
  return {
    date,
    dayNumber,
    pad,
    gate,
    shard,
    planets,
    solution: { angle: 0, power: 0, margin: 0 },
    par: 1,
  };
};

// 生成某一天的关卡:重试不同盐值,直到满足全部质量门:
// 1) 存在带容错的一次发射解;2) 不是直线直达(必须借助引力);
// 3) 门与发射台距离足够;4) 解的力度不在极端边界.
export const generateLevel = (
  date: string,
  dayNumber: number
): { level: Level; attempts: number } => {
  for (let salt = 0; salt < 400; salt++) {
    const level = buildCandidate(date, dayNumber, salt);
    if (isDirectShot(level)) continue;
    const solution = solveLevel(level);
    if (!solution) continue;
    if (solution.power <= MIN_POWER + 5 || solution.power >= MAX_POWER - 5) continue;
    level.solution = solution;
    return { level, attempts: salt + 1 };
  }
  throw new Error(`无法为 ${date} 生成合格关卡(已试 400 个种子)`);
};

// 日期工具:UTC 的 YYYY-MM-DD
export const utcDateString = (d: Date): string => d.toISOString().slice(0, 10);

export const addDays = (dateStr: string, n: number): string => {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDateString(d);
};
