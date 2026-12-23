const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { H, M, awards, best, date } = require("./stats.cjs");
const time = (n) =>
  Math.floor((n || 0) / H) + " ч " + Math.floor(((n || 0) % H) / M) + " мин";
const rank = (n) =>
  [
    "Икринка",
    "Головастик",
    "Лягушонок",
    "Болотный житель",
    "Матёрая жаба",
    "Хозяин пруда",
    "Болотный авторитет",
    "Легенда болота",
    "Бог болота",
  ][[5, 10, 20, 30, 40, 50, 75, 100, Infinity].findIndex((x) => n < x)];
function level(xp) {
  const n = Math.floor(Math.sqrt(xp / 100)) + 1;
  const start = 100 * (n - 1) ** 2,
    end = 100 * n * n;
  return { n, title: rank(n), end, progress: (xp - start) / (end - start) };
}
async function card(name, avatar, s, peer, room, accent = "#adf578") {
  const c = createCanvas(1000, 600),
    x = c.getContext("2d"),
    l = level(s.xp);
  const label = (str, a, b, size, color = "#f4faef", width = 850) => {
    x.fillStyle = color;
    x.font = "bold " + size + 'px "Segoe UI", Arial';
    x.fillText(String(str), a, b, width);
  };
  const box = (a, b, w, h, r, color) => {
    x.fillStyle = color;
    x.beginPath();
    x.roundRect(a, b, w, h, r);
    x.fill();
  };
  box(0, 0, 1000, 600, 0, "#0d2421");
  for (let i = 0; i < 7; i++) {
    x.strokeStyle = "#1b3c34";
    x.lineWidth = 2;
    x.beginPath();
    x.ellipse(850, 60, 90 + i * 42, 36 + i * 25, -0.25, 0, 7);
    x.stroke();
  }
  box(46, 45, 110, 110, 55, accent);
  if (avatar)
    try {
      const img = await loadImage(avatar);
      x.save();
      x.beginPath();
      x.arc(101, 100, 51, 0, 7);
      x.clip();
      x.drawImage(img, 50, 49, 102, 102);
      x.restore();
    } catch {}
  label(name, 182, 96, 42, undefined, 550);
  label(l.title, 184, 137, 24, accent);
  label("УРОВЕНЬ  " + l.n, 765, 101, 25, accent, 195);
  box(48, 190, 904, 12, 6, "#33524a");
  box(48, 190, Math.max(3, 904 * l.progress), 12, 6, accent);
  label(s.xp + " / " + l.end + " XP", 48, 235, 20, "#b1cbc3");
  const cells = [
    ["В голосовых", time(s.voice)],
    ["Сообщения", s.messages],
    ["Достижения", s.badges.length + " / " + awards.length],
    ["В компании", time(s.company)],
    ["Лучшая серия", s.streak + " дн."],
    ["Игры", time(s.game)],
  ];
  cells.forEach(([k, v], i) => {
    const a = 48 + (i % 3) * 305,
      b = 290 + Math.floor(i / 3) * 100;
    label(k, a, b, 21, "#b1cbc3");
    label(v, a, b + 41, 32);
  });
  box(48, 460, 904, 1, 0, "#406059");
  for (const [i, [k, v]] of [
    ["Напарник", peer],
    ["Частый войс", room],
    ["Любимая игра", best(s.titles)[0]],
  ].entries()) {
    label(k, 48 + i * 305, 502, 19, accent);
    label(v || "—", 48 + i * 305, 544, 24, undefined, 275);
  }
  return c.toBuffer("image/png");
}
function paper(rows, start, end) {
  const sum = (k) => rows.reduce((n, r) => n + r.s[k], 0);
  const lead = (k, title, fmt = time) => {
    const r = [...rows].sort((a, b) => b.s[k] - a.s[k])[0];
    return r?.s[k] ? title + " — " + r.name + " · " + fmt(r.s[k]) : "";
  };
  const games = new Map(),
    pairs = [];
  for (const r of rows) {
    for (const [k, v] of Object.entries(r.s.titles))
      games.set(k, (games.get(k) || 0) + v);
    for (const b of rows)
      if (r.id < b.id && r.s.peers[b.id])
        pairs.push([r.name + " и " + b.name, r.s.peers[b.id]]);
  }
  const game = [...games].sort((a, b) => b[1] - a[1])[0],
    duo = pairs.sort((a, b) => b[1] - a[1])[0];
  return [
    `🐸 **Болотные вести · ${date(start)} — ${date(end - 1)}**`,
    `Время участников в войсах — ${time(sum("voice"))}. Сообщений — ${sum("messages")}. Участников с активностью — ${rows.filter((r) => r.s.days).length}. Новых достижений — ${rows.reduce((n, r) => n + r.s.badges.length, 0)}.`,
    lead("voice", "👑 Король болота"),
    lead("night", "🌙 Ночной гоблин"),
    lead("messages", "💬 Главный балабол", String),
    lead("game", "🎮 Игроман"),
    lead("solo", "🪷 Одинокая жаба"),
    lead("session", "Самый долгий заход"),
    duo && "Неразлучники — " + duo[0] + " · " + time(duo[1]),
    game && "Игра недели — " + game[0].slice(0, 80) + " · " + time(game[1]),
    rows.some((r) => r.s.peak) &&
      "В самом людном войсе одновременно было человек — " +
        Math.max(...rows.map((r) => r.s.peak || 0)) +
        ".",
    "Войсы и игры учитываются, пока бот онлайн. Время московское.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
module.exports = { time, level, card, paper };
