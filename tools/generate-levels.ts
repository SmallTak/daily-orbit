// 生成未来 92 天的每日关卡(2026-12-07 ~ 2027-03-08).
// 每个关卡都经过求解器验证:存在带容错的一次发射解,且非直线直达.
// 用法: node --experimental-strip-types --no-warnings=ExperimentalWarning tools/generate-levels.ts
// 输出: src/server/data/levels.ts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { generateLevel, addDays } from '../src/shared/physics.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const START = '2026-12-07'; // 第 0 天(测试日);2026-12-08 为正式第 1 天
const DAYS = 92;

const levels = [];
let worstAttempts = 0;
for (let i = 0; i < DAYS; i++) {
  const date = addDays(START, i);
  const dayNumber = i; // 2026-12-07 为 0,2026-12-08 为 1
  const { level, attempts } = generateLevel(date, dayNumber);
  worstAttempts = Math.max(worstAttempts, attempts);
  levels.push(level);
  console.log(
    `${date} #${dayNumber} 行星${level.planets.length}颗 解:角度${level.solution.angle.toFixed(1)}° 力度${level.solution.power} 容错${level.solution.margin} (尝试${attempts}次)`
  );
}

const out = `// 自动生成文件,勿手动编辑.由 tools/generate-levels.ts 生成.
// 每个关卡均经求解器验证:存在带容错的一次发射解,且必须借助行星引力.
// 覆盖 ${START} 起 ${DAYS} 天.
import type { Level } from '../../shared/physics';

export const LEVELS: Level[] = ${JSON.stringify(levels, null, 2)};

export const levelForDate = (date: string): Level | undefined =>
  LEVELS.find((l) => l.date === date);
`;

writeFileSync(join(__dirname, '..', 'src', 'server', 'data', 'levels.ts'), out);
console.log(`\n完成: ${levels.length} 关,最难生成的一关尝试 ${worstAttempts} 次`);
