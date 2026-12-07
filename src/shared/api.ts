// 客户端与服务端共享的 API 类型
import type { Level } from './physics';

export type DayStats = {
  solvers: number; // 今天已有多少人解出
  distribution: { launches: number; count: number }[]; // 用几次发射解出的分布
};

export type InitResponse = {
  type: 'init';
  postId: string | null;
  username: string;
  date: string; // UTC 今日 YYYY-MM-DD
  dayNumber: number;
  level: Level;
  stats: DayStats;
};

export type ResultRequest = {
  launchesUsed: number; // 1..3
  gotShard: boolean;
};

export type ResultResponse = {
  type: 'result';
  recorded: boolean; // 是否首次记录(同一用户同一天只记一次)
  stats: DayStats;
};
