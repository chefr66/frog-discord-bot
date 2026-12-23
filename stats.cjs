const { DatabaseSync } = require("node:sqlite");
const H = 3600000,
  D = 24 * H,
  M = 60000,
  offset = 3 * H;
const day = (t) => Math.floor((t + offset) / D);
const hour = (t) => Math.floor((t + offset) / H) % 24;
const week = (t) =>
  Math.floor((t + offset - 3 * D - 21 * H) / (7 * D)) * 7 * D +
  3 * D +
  21 * H -
  offset;
const date = (t) => new Date(t + offset).toISOString().slice(0, 10);
const awards = [];
function levels(key, unit, values, names) {
  values.forEach((v, i) =>
    awards.push({
      key,
      limit: v * unit,
      name: names[i],
      xp: [50, 100, 150, 250, 350, 500][i % 6],
    }),
  );
}
levels(
  "voice",
  H,
  [1, 10, 100, 500, 1000, 5000],
  [
    "Первый час",
    "Обжился",
    "Болотный житель",
    "Прописался",
    "Легенда болота",
    "Бессмертный",
  ],
);
levels(
  "joins",
  1,
  [1, 50, 250, 1000],
  ["Первый квак", "Свой человек", "Частый гость", "Всегда на связи"],
);
levels("session", H, [3, 8, 24], ["Засиделся", "Длинная смена", "Квартирант"]);
levels("alone", H, [1], ["Одинокая жаба"]);
levels("companyDay", H, [8, 12], ["На работе", "Безработный"]);
levels("night", H, [1, 20], ["Сова", "Полуночник"]);
levels("deep", H, [20], ["Ночной гоблин"]);
levels("dawn", 1, [1], ["Рассвет в болоте"]);
levels("nightStreak", 1, [7], ["Режим сбит"]);
levels("morning", 1, [1], ["Доброе утро"]);
levels(
  "messages",
  1,
  [1, 100, 1000, 10000],
  ["Подал голос", "Разговорился", "Балабол", "Писатель"],
);
levels("media", 1, [10, 100], ["Первая подборка", "Мемолог"]);
levels("popular", 1, [3, 10], ["Заметили", "Народное признание"]);
levels("crowd", H, [10, 100], ["В компании", "Душа компании"]);
levels("duo", H, [10, 100], ["Напарники", "Неразлучники"]);
levels("game", H, [10, 100, 1000], ["Разминка", "Геймер", "Ветеран"]);
levels("favorite", H, [500], ["Однолюб"]);
levels("dota", H, [100], ["Дотер"]);
levels("gta", H, [100], ["Житель штата"]);
levels("games", 1, [5, 20], ["Исследователь", "Разносторонний"]);
levels("streak", 1, [3, 7, 30], ["На старте", "Каждый день", "Без выходных"]);
levels("return", 1, [1], ["Вернулся с хлебом"]);
levels("bounce", 1, [1], ["Всем пока"]);
levels("last", 1, [1], ["Последний герой"]);
levels("streamWeek", H, [10], ["Радио"]);
levels("fridays", 1, [4], ["Пятничный алкоголизм"]);
levels("gang", 1, [7], ["Болотная мафия"]);
const rare = [
  "Квартирант",
  "Безработный",
  "Ночной гоблин",
  "Рассвет в болоте",
  "Народное признание",
  "Неразлучники",
  "Душа компании",
  "Радио",
  "Пятничный алкоголизм",
  "Дотер",
  "Житель штата",
  "Болотная мафия",
  "Однолюб",
];
for (const a of awards) {
  if (rare.includes(a.name)) a.xp = Math.max(250, a.xp);
  if (["Болотная мафия", "Бессмертный"].includes(a.name)) a.xp = 500;
  a.icon = ["⚪", "🟢", "🔵", "🟣", "🟠", "🔴"][
    [50, 100, 150, 250, 350, 500].indexOf(a.xp)
  ];
}
function add(o, k, n = 1) {
  Object.defineProperty(o, k, {
    value: (Object.hasOwn(o, k) ? o[k] : 0) + n,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}
function best(map = {}) {
  return Object.entries(map).sort((a, b) => b[1] - a[1])[0] || [null, 0];
}
function streak(days, step = 1) {
  let n = 0,
    max = 0,
    prev;
  for (const d of [...days].sort((a, b) => a - b)) {
    n = d === prev + step ? n + 1 : 1;
    prev = d;
    max = Math.max(n, max);
  }
  return max;
}
class Store {
  constructor(file, now = Date.now()) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT);
 CREATE TABLE IF NOT EXISTS hours(u TEXT,h INTEGER,data TEXT,PRIMARY KEY(u,h));
 CREATE TABLE IF NOT EXISTS msg(id TEXT PRIMARY KEY,u TEXT,t INTEGER);
 CREATE INDEX IF NOT EXISTS byuser ON msg(u,t);
 CREATE TABLE IF NOT EXISTS reacts(id TEXT,u TEXT,v TEXT,t INTEGER,PRIMARY KEY(id,v));
 CREATE TABLE IF NOT EXISTS badges(u TEXT,name TEXT,t INTEGER,xp INTEGER,PRIMARY KEY(u,name));
 CREATE TABLE IF NOT EXISTS teams(team TEXT,d INTEGER,PRIMARY KEY(team,d));`);
    this.start = Number(this.get("start") || now);
    this.set("start", this.start);
    this.live = new Map();
    this.last = now;
    this.cache = new Map();
    this.dirty = new Set();
  }
  get(k) {
    return this.db.prepare("select v from meta where k=?").get(k)?.v;
  }
  set(k, v) {
    this.db
      .prepare("insert or replace into meta values(?,?)")
      .run(k, String(v));
  }
  tx(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      fn();
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  update(u, t, fn) {
    const h = Math.floor(t / H) * H;
    const a = JSON.parse(
      this.db.prepare("select data from hours where u=? and h=?").get(u, h)
        ?.data || "{}",
    );
    fn(a);
    this.db
      .prepare("insert or replace into hours values(?,?,?)")
      .run(u, h, JSON.stringify(a));
    this.cache.delete(u);
    this.dirty.add(u);
  }
  message(u, id, t, media = {}) {
    if (
      t < this.start ||
      !this.db.prepare("insert or ignore into msg values(?,?,?)").run(id, u, t)
        .changes
    )
      return;
    this.update(u, t, (a) => {
      add(a, "messages");
      for (const k of Object.keys(media)) if (media[k]) add(a, k, media[k]);
    });
  }
  reaction(id, v, t) {
    const u = this.db.prepare("select u from msg where id=?").get(id)?.u;
    if (
      !u ||
      u === v ||
      !this.db
        .prepare("insert or ignore into reacts values(?,?,?,?)")
        .run(id, u, v, t).changes
    )
      return;
    this.update(u, t, (a) => add(a, "reactions"));
  }
  reset(t) {
    this.live.clear();
    this.last = t;
  }
  tick(t, next) {
    if (t < this.last || t - this.last > 45000) {
      this.reset(t);
      this.live = next;
      return;
    }
    const rooms = new Map();
    for (const [u, s] of this.live)
      if (s.room) {
        if (!rooms.has(s.room)) rooms.set(s.room, []);
        rooms.get(s.room).push(u);
      }
    for (const [u, s] of this.live) {
      const n = next.get(u),
        peers = rooms.get(s.room) || [];
      for (let p = this.last; p < t; ) {
        const end = Math.min(t, (Math.floor(p / H) + 1) * H),
          ms = end - p;
        this.update(u, p, (a) => {
          if (s.game) {
            add(a, "game", ms);
            add((a.games ??= {}), s.game, ms);
            if (/dota 2/i.test(s.game)) add(a, "dota", ms);
            if (/grand theft auto v\b|gta (v|5)\b/i.test(s.game))
              add(a, "gta", ms);
          }
          if (!s.room) return;
          add(a, "voice", ms);
          add((a.rooms ??= {}), s.room, ms);
          s.session = (s.session || 0) + ms;
          a.session = Math.max(a.session || 0, s.session);
          s.alone = peers.length === 1 ? (s.alone || 0) + ms : 0;
          a.alone = Math.max(a.alone || 0, s.alone);
          if (s.mute) add(a, "muted", ms);
          if (s.stream) add(a, "stream", ms);
          if (peers.length > 1) add(a, "company", ms);
          else add(a, "solo", ms);
          if (peers.length >= 4) add(a, "crowd", ms);
          a.peak = Math.max(a.peak || 0, peers.length);
          if (peers.length >= 5) s.large = true;
          if (s.large && peers.length === 1) a.last = 1;
          for (const v of peers) if (v !== u) add((a.peers ??= {}), v, ms);
          if (peers.length >= 4)
            this.db
              .prepare("insert or ignore into teams values(?,?)")
              .run([...peers].sort().join(","), day(p));
        });
        p = end;
      }
      if (s.room && n?.room)
        Object.assign(n, {
          session: s.session,
          alone: n.room === s.room ? s.alone : 0,
          large: n.room === s.room && s.large,
        });
    }
    this.last = t;
    this.live = next;
  }
  join(u, t) {
    const prev = JSON.parse(this.get("joins" + u) || "[]").filter(
      (x) => t - x <= 600000,
    );
    prev.push(t);
    this.set("joins" + u, JSON.stringify(prev));
    this.update(u, t, (a) => {
      add(a, "joins");
      if (hour(t) === 6) a.morning = 1;
      if (prev.length >= 6) a.bounce = 1;
    });
  }
  users() {
    return this.db
      .prepare("select distinct u from hours")
      .all()
      .map((r) => r.u);
  }
  badges(u, lo = 0, hi = Infinity) {
    return this.db
      .prepare("select * from badges where u=? and t>=? and t<? order by t")
      .all(u, lo, hi);
  }
  summary(u, lo = 0, hi = Infinity) {
    const all = !lo && hi === Infinity;
    if (all) {
      this.versionQuery ??= this.db.prepare("PRAGMA data_version");
      const version = this.versionQuery.get().data_version;
      if (this.version !== version) this.cache.clear();
      this.version = version;
    }
    if (all && this.cache.has(u)) return this.cache.get(u);
    const s = {
      voice: 0,
      company: 0,
      solo: 0,
      messages: 0,
      game: 0,
      stream: 0,
      muted: 0,
      reactions: 0,
      joins: 0,
      peers: {},
      rooms: {},
      titles: {},
      night: 0,
      deep: 0,
    };
    const days = new Set(),
      nights = new Set(),
      fri = new Set(),
      daily = {},
      weekly = {},
      dawns = {};
    for (const { h, data } of this.db
      .prepare("select h,data from hours where u=? and h>=? and h<? order by h")
      .iterate(u, lo, hi)) {
      const a = JSON.parse(data),
        d = day(h),
        j = hour(h);
      for (const [k, v] of Object.entries(a)) {
        if (typeof v === "object") {
          for (const [x, y] of Object.entries(v))
            add(k === "games" ? s.titles : s[k], x, y);
        } else if (["session", "alone", "peak"].includes(k))
          s[k] = Math.max(s[k] || 0, v);
        else add(s, k, v);
      }
      if (a.messages || a.voice || a.game || a.joins) days.add(d);
      if (a.voice && j < 6) {
        s.night += a.voice;
        nights.add(d);
        if (j >= 3) s.deep += a.voice;
      }
      if (a.voice && j >= 18 && d % 7 === 1) fri.add(d);
      if (j === 5 || j === 6) add(dawns, d, a.voice || 0);
      add(daily, d, a.company || 0);
      add(weekly, week(h), a.stream || 0);
    }
    s.days = days.size;
    s.streak = streak(days);
    s.nightStreak = streak(nights);
    s.fridays = streak(fri, 7);
    s.current = 0;
    for (
      let d = day(Date.now()) - (days.has(day(Date.now())) ? 0 : 1);
      days.has(d);
      d--
    )
      s.current++;
    s.dawn = Number(best(dawns)[1] >= 2 * H);
    s.companyDay = best(daily)[1];
    s.streamWeek = best(weekly)[1];
    s.games = Object.keys(s.titles).length;
    s.favorite = best(s.titles)[1];
    s.duo = best(s.peers)[1];
    const dates = [...days];
    s.return = Number(dates.some((d, i) => i && d - dates[i - 1] > 30));
    const teams = {};
    for (const { team, d } of this.db
      .prepare("select * from teams where d>=? and d<=?")
      .iterate(day(lo), day(hi)))
      if (team.split(",").includes(u)) (teams[team] ??= []).push(d);
    s.gang = Math.max(0, ...Object.values(teams).map((v) => streak(v)));
    const pop = this.db
      .prepare(
        "select id,count(*) n from reacts where u=? and t>=? and t<? group by id order by n desc limit 1",
      )
      .get(u, lo, hi);
    s.popular = pop?.n || 0;
    s.popId = pop?.id;
    let last = -Infinity,
      count = 0;
    for (const { t } of this.db
      .prepare("select t from msg where u=? and t>=? and t<? order by t")
      .iterate(u, lo, hi))
      if (t - last >= 30000) {
        count++;
        last = t;
      }
    s.badges = this.badges(u, lo, hi);
    s.xp =
      2 * Math.floor(s.company / M) +
      5 * count +
      2 * s.reactions +
      25 * s.days +
      s.badges.reduce((n, b) => n + b.xp, 0);
    if (all) this.cache.set(u, s);
    return s;
  }
  grant(u, t) {
    const s = this.summary(u),
      out = [];
    for (const a of awards)
      if (
        s[a.key] >= a.limit &&
        this.db
          .prepare("insert or ignore into badges values(?,?,?,?)")
          .run(u, a.name, t, a.xp).changes
      )
        out.push(a);
    if (out.length) this.cache.delete(u);
    return out;
  }
}
module.exports = { Store, H, D, M, day, week, date, awards, best };
