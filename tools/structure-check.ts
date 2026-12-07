// 轻量结构自检:在无法 npm install 的情况下,检查 TSX/TS 文件的
// 括号平衡、JSX 标签栈、以及 import 目标是否真实存在.
// 用法: node tools/structure-check.ts
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'src/client/game.tsx',
  'src/client/splash.tsx',
  'src/server/routes/api.ts',
  'src/server/index.ts',
  'src/shared/physics.ts',
  'src/shared/api.ts',
  'tools/generate-levels.ts',
  'tools/self-test.ts',
];
let failures = 0;

// 先去字符串(模板字符串含 ${} 插值,插值里不含反引号),再去注释
const strip = (src: string) =>
  src
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

for (const f of files) {
  const src = readFileSync(join(root, f), 'utf8');
  const clean = strip(src);

  // 括号平衡
  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const ch of clean) {
    if ('([{'.includes(ch)) stack.push(ch);
    else if (')]}'.includes(ch)) {
      if (stack.pop() !== pairs[ch]) {
        console.error(`FAIL ${f}: 括号不匹配 at ${ch}`);
        failures++;
        break;
      }
    }
  }
  if (stack.length) {
    console.error(`FAIL ${f}: 未闭合括号 ${stack.length} 个`);
    failures++;
  }

  // JSX 标签栈:只把 "<字母" 当标签起点.接受条件二选一:
  // 1) 前一个非空字符是 JSX 语境符号(排除泛型 useState<T> 与比较 i < x);
  // 2) 前面是空白且标签是已知 HTML 标签(文本后跟行内标签,如 Angle <b>),
  //    且标签名后紧跟 > / 或空白+属性名(排除 i < b ? 这种比较)。
  const jsxStarters = new Set(['(', '{', '[', '>', ',', ';', ':', '=', '&', '|', '?', '!', '+', '-']);
  const htmlTags = new Set([
    'div', 'span', 'p', 'section', 'header', 'footer', 'button', 'label',
    'input', 'canvas', 'h1', 'h2', 'h3', 'h4', 'a', 'b', 'i', 'em', 'strong',
    'ul', 'ol', 'li', 'table', 'tr', 'td', 'th', 'img', 'br', 'hr', 'form',
    'select', 'option', 'textarea', 'main', 'nav', 'article', 'small',
  ]);
  const tagStack: { tag: string; line: number }[] = [];
  const lineOf = (idx: number) => clean.slice(0, idx).split('\n').length;
  let i = 0;
  while (i < clean.length) {
    if (clean[i] === '<' && /[A-Za-z]/.test(clean[i + 1] ?? '')) {
      let j = i - 1;
      while (j >= 0 && /\s/.test(clean[j])) j--;
      const prev = j < 0 ? '' : clean[j];
      // 读标签名
      let k = i + 1;
      while (k < clean.length && /[\w.]/.test(clean[k])) k++;
      const tag = clean.slice(i + 1, k);
      const afterTag = clean[k] ?? '';
      const afterWs = clean.slice(k).match(/^\s+([A-Za-z])/)?.[1];
      const isJsx =
        j < 0 ||
        jsxStarters.has(prev) ||
        prev === '>' ||
        ((prev === '' || /\s/.test(clean[i - 1] ?? '')) &&
          htmlTags.has(tag) &&
          (afterTag === '>' || afterTag === '/' || !!afterWs));
      if (isJsx) {
        // 扫描到标签结束的 >,跳过 {...} 与引号
        let depth = 0;
        let selfClose = false;
        while (k < clean.length) {
          const c = clean[k];
          if (c === '{') depth++;
          else if (c === '}') depth--;
          else if (c === '>' && depth === 0) {
            selfClose = clean[k - 1] === '/';
            break;
          }
          k++;
        }
        if (!['input', 'br', 'img', 'hr', 'meta', 'link'].includes(tag) && !selfClose) {
          tagStack.push({ tag, line: lineOf(i) });
        }
        i = k + 1;
        continue;
      }
    }
    if (clean[i] === '<' && clean[i + 1] === '/') {
      let k = i + 2;
      while (k < clean.length && /[\w.]/.test(clean[k])) k++;
      const tag = clean.slice(i + 2, k);
      const open = tagStack.pop();
      if (!open || open.tag !== tag) {
        console.error(
          `FAIL ${f}: 第 ${lineOf(i)} 行 </${tag}> 与栈顶 ${open ? `<${open.tag}> (第 ${open.line} 行)` : '空栈'} 不匹配`
        );
        failures++;
      }
      i = k + 1;
      continue;
    }
    i++;
  }
  if (tagStack.length) {
    console.error(
      `FAIL ${f}: 未闭合 JSX 标签: ${tagStack.map((t) => `<${t.tag}>@${t.line}`).join(', ')}`
    );
    failures++;
  }

  // import 目标存在(相对路径):先去掉模板字符串(生成器用它拼 levels.ts,
  // 里面的 import 是目标文件的,不是本文件的),再在剩余源码里找 import。
  const noTemplate = src.replace(/`(?:\\.|[^`\\])*`/g, '``');
  for (const m of noTemplate.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
    const target = m[1];
    const base = join(root, dirname(f), target);
    const ok =
      existsSync(base) ||
      existsSync(base + '.ts') ||
      existsSync(base + '.tsx') ||
      existsSync(base + '.css');
    if (!ok) {
      console.error(`FAIL ${f}: import 目标不存在: ${target}`);
      failures++;
    }
  }
}
console.log(failures === 0 ? '结构自检通过' : `结构自检失败 ${failures} 项`);
process.exit(failures === 0 ? 0 : 1);
