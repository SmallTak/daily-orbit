import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import { levelForDate, LEVELS } from '../data/levels';
import { utcDateString } from '../../shared/physics';
import type {
  DayStats,
  InitResponse,
  ResultRequest,
  ResultResponse,
} from '../../shared/api';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

const statsKey = (date: string) => `orbit:stats:${date}`;
const userKey = (date: string, username: string) =>
  `orbit:user:${date}:${username}`;

const readStats = async (date: string): Promise<DayStats> => {
  // 只用 get/incrBy/set 三个最基础的 Redis 命令,避免哈希命令在不同版本的差异
  const [solvers, d1, d2, d3] = await Promise.all([
    redis.get(`${statsKey(date)}:solvers`),
    redis.get(`${statsKey(date)}:d1`),
    redis.get(`${statsKey(date)}:d2`),
    redis.get(`${statsKey(date)}:d3`),
  ]);
  const n = (v: string | null | undefined) => (v ? parseInt(v, 10) : 0);
  return {
    solvers: n(solvers),
    distribution: [
      { launches: 1, count: n(d1) },
      { launches: 2, count: n(d2) },
      { launches: 3, count: n(d3) },
    ],
  };
};

api.get('/init', async (c) => {
  // 在 Reddit 外预览时 postId/用户名可能缺失:仍返回今日关卡,保证可玩
  const { postId } = context;
  const date = utcDateString(new Date());
  const level = levelForDate(date) ?? LEVELS[LEVELS.length - 1];
  if (!level) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'No levels available' },
      500
    );
  }
  try {
    const [username, stats] = await Promise.all([
      reddit.getCurrentUsername().catch(() => null),
      readStats(date).catch(() => ({ solvers: 0, distribution: [] as DayStats['distribution'] })),
    ]);
    return c.json<InitResponse>({
      type: 'init',
      postId: postId ?? null,
      username: username ?? 'anonymous',
      date,
      dayNumber: level.dayNumber,
      level,
      stats,
    });
  } catch (error) {
    console.error(`API Init Error:`, error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Initialization failed' },
      500
    );
  }
});

api.post('/result', async (c) => {
  const date = utcDateString(new Date());
  let body: ResultRequest;
  try {
    body = await c.req.json<ResultRequest>();
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid JSON body' },
      400
    );
  }
  const launchesUsed = Math.min(3, Math.max(1, Math.floor(body.launchesUsed) || 3));
  try {
    const username = (await reddit.getCurrentUsername().catch(() => null)) ?? 'anonymous';
    // 同一用户同一天只记一次成绩
    const already = await redis.get(userKey(date, username));
    let recorded = false;
    if (!already) {
      await redis.set(userKey(date, username), String(launchesUsed));
      await redis.incrBy(`${statsKey(date)}:solvers`, 1);
      await redis.incrBy(`${statsKey(date)}:d${launchesUsed}`, 1);
      recorded = true;
    }
    const stats = await readStats(date);
    return c.json<ResultResponse>({ type: 'result', recorded, stats });
  } catch (error) {
    console.error(`API Result Error:`, error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Failed to record result' },
      500
    );
  }
});
