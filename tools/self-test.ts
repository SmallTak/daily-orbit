// 物理与关卡自检(只依赖我自己的 shared/physics 与生成的关卡数据).
// 用法: node --experimental-strip-types --no-warnings=ExperimentalWarning tools/self-test.ts
import { LEVELS } from '../src/server/data/levels.ts';
import {
  simulate,
  PREVIEW_SECONDS,
  MAX_SIM_SECONDS,
  type Level,
} from '../src/shared/physics.ts';

let failures = 0;
const check = (cond: boolean, msg: string) => {
  if (!cond) {
    failures++;
    console.error(`FAIL: ${msg}`);
  }
};

// 1) 每个关卡记录的解必须真实获胜
for (const level of LEVELS as Level[]) {
  const r = simulate(level, level.solution.angle, level.solution.power);
  check(r.outcome === 'win', `${level.date} 记录解未获胜: ${r.outcome}`);
}
// 2) 确定性:同一输入两次模拟轨迹完全一致
const l0 = LEVELS[0] as Level;
const a = simulate(l0, l0.solution.angle, l0.solution.power);
const b = simulate(l0, l0.solution.angle, l0.solution.power);
check(
  JSON.stringify(a.points) === JSON.stringify(b.points),
  '模拟不确定:两次轨迹不同'
);
// 3) 预览是完整飞行的前缀(预览看到什么,实际就飞什么)
const preview = simulate(l0, 20, 300, 4, PREVIEW_SECONDS);
const full = simulate(l0, 20, 300, 4, MAX_SIM_SECONDS);
check(
  preview.points.length <= full.points.length &&
    preview.points.every(
      (p, i) => p.x === full.points[i].x && p.y === full.points[i].y
    ),
  '预览轨迹不是完整飞行的前缀'
);
// 4) 关卡数据完整性
check(LEVELS.length === 92, `关卡数量应为 92,实为 ${LEVELS.length}`);
const dates = new Set((LEVELS as Level[]).map((l) => l.date));
check(dates.size === 92, '关卡日期有重复');
for (const level of LEVELS as Level[]) {
  check(level.planets.length >= 2 && level.planets.length <= 4, `${level.date} 行星数异常`);
  check(level.solution.margin >= 3, `${level.date} 解容错不足: ${level.solution.margin}`);
  check(level.par === 1, `${level.date} par 异常`);
}
console.log(
  failures === 0
    ? `全部自检通过: ${LEVELS.length} 关,解可复现,模拟确定,预览与实飞一致`
    : `自检失败 ${failures} 项`
);
process.exit(failures === 0 ? 0 : 1);
