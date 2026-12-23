for (const key of ["GUILD_ID","APP_ID","CHAT_CHANNEL_ID","FROG_ROLE_ID","NEWS_CHANNEL_ID","JOURNAL_CHANNEL_ID"]) {
  if (!/^\d{17,20}$/.test(process.env[key] || "")) throw Error("Check " + key);
}
const {
  Client,
  Events: E,
  GatewayIntentBits: I,
  Partials,
  ActivityType,
  Routes,
} = require("discord.js");
const fs = require("node:fs"),
  path = require("node:path");
const { Store, H, D, date } = require("./stats.cjs");
const { catchUp, alreadyPosted } = require("./weekly.cjs");
const { paper } = require("./views.cjs");
const { newspaper } = require("./newspaper.cjs");
const { commands, reply, members, news } = require("./commands.cjs");
const { awardFile } = require("./award.cjs");
const notices = require("./notices.cjs");
const guild = process.env.GUILD_ID,
  app = process.env.APP_ID;
const token = process.env.DISCORD_TOKEN?.trim();
delete process.env.DISCORD_TOKEN;
if (!token || Buffer.from(token.split(".")[0], "base64url").toString() !== app)
  throw Error("Check DISCORD_TOKEN and APP_ID");
const dir = path.join(process.env.LOCALAPPDATA || __dirname, "frog-bot-data");
fs.mkdirSync(dir, { recursive: true });
const log = (...args) =>
  fs.appendFileSync(
    path.join(dir, "events.log"),
    new Date().toISOString() + " " + args.join(" ") + "\n",
  );
const error = (label, e) => log(label, e.name, e.code, e.status);
const status = (s) => {
  console.log(s);
  fs.writeFileSync(
    "status.log",
    s + " " + new Date().toISOString() + " PID " + process.pid + " managed",
  );
};
const bot = new Client({
  intents: [
    I.Guilds,
    I.GuildMembers,
    I.GuildVoiceStates,
    I.GuildPresences,
    I.GuildMessages,
    I.GuildMessageReactions,
    I.MessageContent,
  ],
  partials: [Partials.Message, Partials.Reaction, Partials.User],
  allowedMentions: { parse: [] },
});
let db,
  g,
  online = false,
  busy = false,
  starting = false;
const now = Date.now;
function snapshot() {
  const map = new Map();
  for (const m of g.members.cache.values()) {
    if (m.user.bot) continue;
    const v = m.voice,
      room = v.channelId !== g.afkChannelId ? v.channelId : null;
    const game = m.presence?.activities.find(
      (a) => a.type === ActivityType.Playing,
    )?.name;
    if (room || game)
      map.set(m.id, { room, game, mute: v.mute, stream: v.streaming });
  }
  return map;
}
function tick() {
  if (!online || !g.available || !bot.isReady()) return;
  const t = now();
  db.tx(() => db.tick(t, snapshot()));
}
function record(m) {
  if (
    m.guildId !== guild ||
    m.author?.bot ||
    !m.author ||
    m.system ||
    m.webhookId
  )
    return;
  const media = { images: 0, videos: 0, gifs: 0 };
  for (const a of m.attachments.values()) {
    const type = a.contentType || "";
    if (type.startsWith("image/gif")) media.gifs++;
    else if (type.startsWith("image/")) media.images++;
    else if (type.startsWith("video/")) media.videos++;
  }
  if (/https?:\/\/(?:www\.)?(?:tenor\.com|giphy\.com)\//i.test(m.content || ""))
    media.gifs++;
  if (Object.values(media).some(Boolean)) media.media = 1;
  db.message(m.author.id, m.id, m.createdTimestamp, media);
}
let recovering, historyReady = false;
function recover() {
  if (recovering) return recovering;
  historyReady = false;
  recovering = readHistory().then(ok => { historyReady = ok; })
    .finally(() => { recovering = undefined; });
  return recovering;
}
async function readHistory() {
  let complete = true;
  const end = now();
  for (const c of g.channels.cache.values()) {
    if (
      ![0, 2, 5, 13].includes(c.type) ||
      !c.permissionsFor(g.members.me)?.has("ReadMessageHistory")
    )
      continue;
    const key = "history" + c.id,
      cut = Number(db.get(key) || db.start);
    if (
      !c.lastMessageId ||
      Number(BigInt(c.lastMessageId) >> 22n) + 1420070400000 < cut
    ) {
      db.set(key, end);
      continue;
    }
    try {
      let before;
      while (true) {
        const batch = await c.messages.fetch({
          limit: 100,
          before,
          cache: false,
        });
        db.tx(() => {
          for (const m of batch.values())
            if (m.createdTimestamp >= cut) record(m);
        });
        if (batch.size < 100 || batch.last().createdTimestamp < cut) break;
        before = batch.last().id;
      }
      db.set(key, end);
    } catch (e) {
      complete = false;
      error("history " + c.id, e);
    }
  }
  return complete;
}
async function sendOnce(key, content, files = []) {
  if (db.get(key) === "sent") return;
  const channel = g.channels.cache.get(news);
  if (
    !channel ||
    !channel.permissionOverwrites.cache.get(guild)?.deny.has("ViewChannel")
  )
    return;
  const marker = "-# " + key;
  if (db.get(key) === "sending") {
    const since = key.startsWith("week") ? Number(key.slice(4)) : now() - D;
    if (await alreadyPosted(channel, app, marker, since)) {
      db.set(key, "sent");
      return;
    }
  }
  db.set(key, "sending");
  await channel.send({
    files,
    content: content + "\n" + marker,
    allowedMentions: { parse: [] },
    nonce: require("node:crypto")
      .createHash("sha256")
      .update(key)
      .digest("hex")
      .slice(0, 22),
    enforceNonce: true,
  });
  db.set(key, "sent");
}
let retryRosterAt = 0;
async function maintenance() {
  if (!online || busy || !bot.isReady() || recovering) return;
  busy = true;
  try {
    tick();
    if (retryRosterAt && now() >= retryRosterAt) {
      retryRosterAt = now() + 5 * 60000;
      try {
        const fetched = await g.members.fetch({ withPresences: true });
        if (online && notices.reconcile(db, g, fetched)) retryRosterAt = 0;
      } catch (e) { error("roster", e); }
    }
    await notices.reportLeaves(db, g).catch(e => error("offline-leaves", e));
    if (!historyReady) await recover();
    const t = now(), today = date(t);
    if (db.get("backup") !== today) {
      const file = path.join(dir, today + ".sqlite");
      if (!fs.existsSync(file)) db.db.prepare("VACUUM INTO ?").run(file);
      db.set("backup", today);
      for (const f of fs.readdirSync(dir))
        if (/^\d{4}-\d\d-\d\d\.sqlite$/.test(f) && f < date(t - 14 * D))
          fs.unlinkSync(path.join(dir, f));
    }
    const list = members(g, db);
    const wins = [];
    for (const u of db.dirty) {
      const a = db.grant(u, t);
      db.dirty.delete(u);
      if (a.length) notices.awarded(g, u, a).catch(e => error("award-log", e));
      const m = list.find((m) => m.id === u);
      if (m)
        for (const b of a)
          if (b.xp >= 150)
            wins.push([m.displayName, b]);
    }
    for (let i = 0; i < wins.length; i += 5) {
      const files = wins.slice(i, i + 5).map(([name, badge], j) => ({
        ...awardFile(name, badge, t),
        name: "award-" + (i + j + 1) + ".png",
      }));
      await sendOnce("Награды " + t + "-" + i, "🏅 **" +
        (files.length === 1 ? "Новое достижение" : "Новые достижения") + "**", files);
    }
    if (historyReady) await catchUp(db, t, async (key, start, end) => {
      if (!online || !bot.isReady()) return;
      const rows = list.map((m) => ({
        name: m.displayName,
        id: m.id,
        s: db.summary(m.id, Math.floor(start / H) * H, end),
      }));
      const description = paper(rows, start, end).slice(0, 1000);
      await sendOnce(key, "🐸 **Болотные вести** · " + date(end), [{
        attachment: newspaper(rows, start, end),
        name: "bolotnye-vesti-" + date(end) + ".png",
        description,
      }]);
    });
    status("Online " + bot.user.tag);
  } catch (e) {
    error("maintenance", e);
  } finally {
    busy = false;
  }
}
function pause() {
  if (!db) return;
  online = false;
  db.reset(now());
  status("Disconnected");
}
async function connect() {
  if (starting) return;
  starting = true;
  try {
    g = bot.guilds.cache.get(guild);
    if (!g?.available || bot.user.id !== app) throw Error("Unavailable");
    const fetched = await g.members.fetch({ withPresences: true });
    retryRosterAt = notices.reconcile(db, g, fetched) ? 0 : now() + 5 * 60000;
    db.set("panelNames", JSON.stringify(Object.fromEntries(
      g.members.cache.map(m => [m.id, m.displayName]),
    )));
    db.reset(now());
    db.live = snapshot();
    online = true;
    for (const u of db.users()) db.dirty.add(u);
    status("Online " + bot.user.tag);
    log("ready", g.memberCount, "members", db.live.size, "active");
    const existing = await g.commands.fetch();
    for (const c of commands) {
      const old = existing.find((x) => x.name === c.name);
      if (!old) await g.commands.create(c);
      else if (!old.equals(c)) await g.commands.edit(old, c);
    }
    log("commands", (await g.commands.fetch()).size);
    await recover();
    await maintenance();
  } catch (e) {
    error("connect", e);
    setTimeout(() => process.exit(1), 5000);
  } finally {
    starting = false;
  }
}
bot.on(E.GuildMemberAdd, async m => {
  if (m.guild.id !== guild) return;
  notices.trackMember(db, m, true);
  if (m.user.bot) return;
  try { await notices.welcome(m); } catch (e) { error("welcome", e); }
});
bot.on(E.GuildMemberRemove, m => {
  if (m.guild.id !== guild) return;
  notices.trackMember(db, m, false);
  notices.left(m).catch(e => error("leave-log", e));
});
bot.on(E.VoiceStateUpdate, (a, b) => {
  if (!online || b.guild.id !== guild || b.member?.user.bot || !b.member)
    return;
  tick();
  if (
    (!a.channelId || a.channelId === g.afkChannelId) &&
    b.channelId &&
    b.channelId !== g.afkChannelId
  )
    db.join(b.id, now());
});
bot.on(E.PresenceUpdate, (_, p) => {
  if (p.guild?.id === guild) tick();
});
bot.on(E.MessageCreate, (m) => {
  if (db && m.guildId === guild) db.tx(() => record(m));
});
bot.on(E.MessageReactionAdd, async (r, user) => {
  if (!db || r.message.guildId !== guild) return;
  try {
    if (user.partial) user = await user.fetch();
    if (user.bot) return;
    if (r.message.partial) await r.message.fetch();
    if (r.message.id === process.env.GUIDE_MESSAGE_ID &&
        r.message.channelId === process.env.CHAT_CHANNEL_ID &&
        r.message.author.id === app && r.message.pinned &&
        !r.emoji.id && r.emoji.name === "🐸") {
      const member = await r.message.guild.members.fetch(user.id);
      const role = r.message.guild.roles.cache.get(process.env.FROG_ROLE_ID);
      if (role?.editable && !role.permissions.has("Administrator") &&
          !member.roles.cache.has(role.id))
        await member.roles.add(role, "🐸 под закреплённым гайдом");
    }
    db.tx(() => {
      record(r.message);
      db.reaction(r.message.id, user.id, now());
    });
  } catch (e) {
    error("reaction", e);
  }
});
bot.on(E.InteractionCreate, async (i) => {
  if (i.guildId !== guild || !(i.isChatInputCommand() || i.isButton())) return;
  try {
    if (!online)
      return await i.reply({
        content: "Бот подключается. Повтори через минуту.",
        flags: 64,
      });
    tick();
    await reply(i, db);
  } catch (e) {
    error("interaction", e);
    if (i.deferred)
      await i
        .editReply({ content: "Не удалось получить данные. Попробуй ещё раз." })
        .catch(() => {});
  }
});
bot.on(E.ShardDisconnect, pause);
bot.on(E.ShardReconnecting, pause);
bot.on(E.ShardResume, () => {
  if (db) {
    g = bot.guilds.cache.get(guild);
    db.reset(now());
    db.live = snapshot();
    online = true;
    recover().then(maintenance).catch((e) => error("recover", e));
  }
});
bot.on(E.GuildUnavailable, (x) => {
  if (x.id === guild) pause();
});
bot.on(E.GuildAvailable, (x) => {
  if (x.id === guild && db && !online && bot.isReady()) connect();
});
bot.on(E.Error, (e) => error("discord", e));
bot.on(E.ClientReady, connect);
process.on("uncaughtException", (e) => {
  error("fatal", e);
  process.exit(1);
});
process.on("unhandledRejection", (e) => error("async", e || {}));
const lock = require("node:net").createServer();
lock.on("error", (e) => process.exit(e.code === "EADDRINUSE" ? 0 : 1));
const socket = process.platform === "linux" ? "\0frog-bot-" + app : "\\\\.\\pipe\\frog-bot-" + app;
lock.listen(socket, () => {
  db = new Store(path.join(dir, "stats.sqlite"));
  status("Connecting");
  const stop = path.join(dir, "stop-" + process.pid);
  fs.rmSync(stop, { force: true });
  const shutdown = async () => {
    clearInterval(control);
    fs.rmSync(stop, { force: true });
    tick();
    online = false;
    await bot.destroy();
    status("Stopped");
    log("stopped");
    process.exit(0);
  };
  const control = setInterval(() => {
    if (!busy && fs.existsSync(stop)) shutdown();
  }, 1000);
  process.once("SIGTERM", shutdown);
  bot.login(token).catch((e) => {
    error("login", e);
    process.exit(1);
  });
  setInterval(tick, 15000);
  setInterval(maintenance, 30000);
  setInterval(() => {
    if (online && !starting) recover().catch((e) => error("recover", e));
  }, H);
  let last = now();
  setInterval(() => {
    if (online && bot.isReady()) last = now();
    else if (now() - last > 180000) process.exit(1);
  }, 30000);
});
