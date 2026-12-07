# Daily Orbit — Devpost 提交材料(草稿,待用户在 Devpost 上粘贴提交)

> 状态:代码已完成并通过本地验证;**尚未在 Devpost 提交**。提交需要
> Devpost 账号 + Reddit 开发者账号登录,均须用户本人操作(见文末
> "需要用户本人做的事")。

## 作品信息

- **作品名:** Daily Orbit
- **App 名:** `daily-orbit`
- **一句话:** 每天一个新星系:借行星引力弹弓,把探测器送进跃迁门。每天 3 次发射机会。
- **Devpost 页面:** https://redditgameofday2026.devpost.com/
- **应用链接(待上传后填写):** https://developers.reddit.com/apps/daily-orbit
- **演示帖链接(待发帖后填写):** (测试 subreddit 的公开帖子链接)
- **GitHub 仓库:** https://github.com/SmallTak/daily-orbit

## 粘贴到 Devpost 的项目描述(英文)

**Daily Orbit — a new star system every day.**

Every day at midnight UTC, a brand-new star system appears: 2–4 planets, a
glowing warp gate, and one small probe on a launch pad. Drag to aim, pick
your power, and launch. Planets pull your probe off course — use their
gravity to slingshot around them and thread the gate. Three launches a day.

What makes it a daily game, not a one-off toy:

- **92 days of verified content.** Every level is proven solvable by an
  offline solver before it ships: a one-launch solution exists, it is never
  a straight shot (gravity is mandatory), and it has aiming tolerance so
  humans can actually hit it.
- **Honest physics.** The aim preview, the flight animation and the solver
  all run the exact same simulation, so what you see is what flies.
- **A real daily loop.** Streaks, a gold stardust shard to chase, your last
  flight left on the chart as a faint trail to learn from, and a result card
  with the day's solver count and launch distribution — plus a copyable
  result to paste in the comments.
- **Built for the feed.** A light splash view in the feed, one tap to expand
  into the full game; keyboard and touch controls; no sign-up, no waiting.

Built with Devvit Web (React + Vite + Tailwind, Hono server, Redis for daily
stats). All art is drawn in code — no stock assets.

## 评审标准对照

- **Delightful UX:** 拖动瞄准 + 1.6 秒轨迹预览 + 上一发残影复盘,3 次发射的紧张感;键盘/触屏均可玩。
- **Polish:** 深空主题、行星光环/星云/闪烁星空均为代码绘制;92 天关卡全部求解器验证,自检脚本可复现。
- **Reddit-y:** 每日成绩可复制到评论区比拼;结果卡展示当天全社区解出人数与发射次数分布;连胜机制鼓励每天回来。
- **Daily Content:** 每天午夜 UTC 刷新星系,难度按 2/3/4 颗行星轮换。

## 需要用户本人做的事(按顺序,约 20–30 分钟)

1. **注册/登录 Devpost** (https://redditgameofday2026.devpost.com/,
   点 Register):需 Devpost 账号(邮箱注册即可,免费)。
2. **Reddit 账号 + 开发者接入:**
   在有本机的终端里,进入 `daily-orbit` 目录执行:
   `npm install && npm run login` (浏览器里用 Reddit 账号授权 Devvit CLI)。
3. **上传应用(不发布):** `npm run deploy` —— 只 upload,不 publish。
   上传后在 https://developers.reddit.com/apps/daily-orbit 确认能看到应用。
4. **建测试 subreddit(< 200 人)** 并安装应用,用菜单
   "Create today's Daily Orbit post" 发一个公开演示帖,复制帖子链接。
5. **在 Devpost 提交:** 填项目描述(用上方英文)、粘贴应用链接与演示帖链接、
   确认 README 已在仓库根目录。
6. **可选:** 录一段 1–2 分钟演示视频(脚本见 `DEMO_VIDEO_SCRIPT.md`),
   上传到 Devpost(视频非必填,但有助于评审理解玩法)。

## 时间节点(官方页面核实,2026-12-07 03:10 UTC 查询)

- **截止:** 2026-12-08 18:00 PT = 2026-12-09 02:00 UTC = 北京时间 2026-12-09 10:00
- **评审:** 2026-12-09 ~ 2026-12-16
- **公布:** 2026-12-17 约 15:00 PT
- **奖金:** Best Daily Game $15,000; Best Ported Daily Game $6,000;
  Honorable Mentions 10 × $1,000; Devvit Helper Award 6 × $500;
  Feedback Awards 5 × $200。总额 $35,000。
- **注意:** 官方明确要求不要提交发布审核(app 不需要 published,保持 private
  upload 即可);参赛者须达当地成年年龄;巴西、魁北克、俄罗斯、克里米亚、
  古巴、伊朗、朝鲜、叙利亚等受制裁地区居民不可参赛。
