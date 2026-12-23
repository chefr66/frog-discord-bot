const { MessageFlags, escapeMarkdown } = require("discord.js");
const { H, D, day, awards, best, date } = require("./stats.cjs");
const { time, card, level } = require("./views.cjs");
const { awardFile } = require("./award.cjs");
const frog = process.env.FROG_ROLE_ID,
  news = process.env.NEWS_CHANNEL_ID;
const commands = Object.entries({
  profile: "Карточка участника",
  stats: "Подробная статистика",
  top: "Рейтинг участников",
  compare: "Сравнить с другом",
  duo: "С кем чаще сидишь в войсе",
  server: "Сводка сервера",
  achievements: "Достижения и прогресс",
  settings: "Видимость профиля и цвет карточки",
}).map(([name, description]) => ({
  name,
  description,
  options: ["profile", "stats", "compare", "achievements"].includes(name)
    ? [
        {
          type: 6,
          name: "user",
          description: "Участник",
          required: name === "compare",
        },
      ]
    : [],
}));
const row = (items) => ({
  type: 1,
  components: items.map(([label, custom_id, on]) => ({
    type: 2,
    style: on ? 3 : 2,
    label,
    custom_id,
  })),
});
const periods = ["Сегодня", "Неделя", "Месяц", "Всё время"];
function since(p, t) {
  const midnight = day(t) * D - 3 * H;
  return [
    midnight,
    midnight - ((day(t) + 3) % 7) * D,
    Date.parse(
      new Date(t + 3 * H).toISOString().slice(0, 7) + "-01T00:00:00+03:00",
    ),
    0,
  ][p];
}
function members(g, store) {
  return [...g.members.cache.values()].filter(
    (m) =>
      !m.user.bot && m.roles.cache.has(frog) && !store.get("hidden" + m.id),
  );
}
const clean = (s) => escapeMarkdown(s).replace(/@/g, "＠");
async function reply(i, store) {
  const g = i.guild,
    me = i.user.id;
  const button = i.isButton();
  if (button) await i.deferUpdate();
  else await i.deferReply({ flags: MessageFlags.Ephemeral });
  const send = (content, components = [], files = []) =>
    i.editReply({
      content,
      components,
      files,
      attachments: [],
      allowedMentions: { parse: [] },
    });
  let [cmd, u, p, page] = button
    ? i.customId.split(":")
    : [i.commandName, i.options.getUser("user")?.id || me, 3, 0];
  p = Number(p);
  page = Number(page);
  if (cmd === "settings" || cmd === "hide" || cmd === "color") {
    if (cmd === "hide")
      store.set("hidden" + me, store.get("hidden" + me) ? "" : "1");
    if (cmd === "color")
      store.set("blue" + me, store.get("blue" + me) ? "" : "1");
    return send(
      "Профиль " +
        (store.get("hidden" + me)
          ? "скрыт из рейтинга и газеты."
          : "виден Лягушкам и участвует в рейтинге и газете, если у тебя есть роль Лягушки.") +
        " Статистика продолжает собираться.",
      [
        row([
          [store.get("hidden" + me) ? "Показать" : "Скрыть", "hide"],
          ["Сменить цвет", "color"],
        ]),
      ],
    );
  }
  const list = members(g, store),
    allowed =
      i.member.roles.cache.has(frog) ||
      i.member.permissions.has("Administrator");
  const visible = (id) =>
    id === me || (allowed && list.some((m) => m.id === id));
  const member = g.members.cache.get(u);
  if (!visible(u) || !member || member.user.bot)
    return send("Профиль недоступен.");
  if (!allowed && ["top", "server", "compare"].includes(cmd))
    return send("Общая статистика доступна Лягушкам.");
  const lo = since(p, Date.now()),
    s = store.summary(u, lo);
  const name = (id) =>
    (visible(id) && g.members.cache.get(id)?.displayName) || "—";
  const nav = row(
    ["profile", "stats", "achievements", "top", "settings"].map((k, j) => [
      ["Профиль", "Статистика", "Награды", "Топ", "Настройки"][j],
      k + ":" + (["top", "settings"].includes(k) ? me : u) + ":3:0:nav",
      k === cmd,
    ]),
  );
  const tabs = row(
    periods.map((a, j) => [a, cmd + ":" + u + ":" + j + ":" + page + ":period", p === j]),
  );
  const controls = [tabs, nav],
    title = "**" + clean(name(u)) + " · " + periods[p] + "**\n";
  const peers = Object.entries(s.peers)
    .filter(([id]) => visible(id))
    .sort((a, b) => b[1] - a[1]);
  const room = g.channels.cache.get(best(s.rooms)[0]);
  const roomName = room?.permissionsFor(i.member)?.has("ViewChannel")
    ? room.name
    : "—";
  if (cmd === "profile") {
    const png = await card(
      name(u),
      member.displayAvatarURL({ extension: "png", size: 128 }),
      s,
      name(peers[0]?.[0]),
      roomName,
      store.get("blue" + u) ? "#89ddff" : undefined,
    );
    return send(
      "Серия активности — " + s.current + " дн. · Учёт с " + date(store.start),
      [nav],
      [{ attachment: png, name: "profile.png" }],
    );
  }
  if (cmd === "cards") {
    const earned = [...s.badges].reverse();
    const b = earned[page];
    const a = awards.find(item => item.name === b?.name);
    if (!a) return send("Карточка недоступна.", [nav]);
    const buttons = [["К списку", "achievements:" + u + ":3:0"]];
    if (page > 0) buttons.unshift(["Назад", "cards:" + u + ":3:" + (page - 1)]);
    if (page + 1 < earned.length) buttons.push(["Дальше", "cards:" + u + ":3:" + (page + 1)]);
    return send("Карточка " + (page + 1) + " из " + earned.length,
      [row(buttons), nav], [awardFile(name(u), a, b.t)]);
  }
  if (cmd === "achievements") {
    const lines = awards.map((a, j) => {
      const b = s.badges.find((b) => b.name === a.name);
      const fmt = [
        "voice",
        "session",
        "alone",
        "companyDay",
        "night",
        "deep",
        "crowd",
        "duo",
        "game",
        "favorite",
        "dota",
        "gta",
        "streamWeek",
      ].includes(a.key)
        ? time
        : String;
      return b
        ? a.icon + " " + a.name + " · +" + b.xp + " XP · " + date(b.t)
        : j >= 45
          ? "🔒 Секретное достижение"
          : "▫️ " + a.name + " · " + fmt(s[a.key] || 0) + " / " + fmt(a.limit);
    });
    const pages = Math.ceil(lines.length / 10);
    return send(
      "**" +
        clean(name(u)) +
        " · " +
        s.badges.length +
        " из " +
        lines.length +
        "**\n" +
        lines.slice(page * 10, page * 10 + 10).join("\n"),
      [
        row([
          ["Назад", "achievements:" + u + ":3:" + ((page + pages - 1) % pages)],
          ["Дальше", "achievements:" + u + ":3:" + ((page + 1) % pages)],
          ...(s.badges.length ? [["Карточки", "cards:" + u + ":3:0"]] : []),
        ]),
        nav,
      ],
    );
  }
  if (cmd === "duo")
    return send(
      title +
        (peers
          .slice(0, 10)
          .map(([id, t]) => clean(name(id)) + " · " + time(t))
          .join("\n") || "Пока нет совместных сессий с видимыми участниками."),
      controls,
    );
  if (cmd === "top" || cmd === "server") {
    const data = list
      .map((m) => ({ m, s: store.summary(m.id, lo) }))
      .filter((r) => r.s.days);
    const sum = (k) => data.reduce((n, r) => n + r.s[k], 0);
    if (cmd === "server")
      return send(
        "**Лягушки · " +
          periods[p] +
          "**\nАктивных участников — " +
          data.length +
          "\nВ войсах — " +
          time(sum("voice")) +
          "\nСообщений — " +
          sum("messages") +
          "\nВ играх — " +
          time(sum("game")),
        controls,
      );
    const k = ["xp", "voice", "messages", "game"][page];
    const lines = data
      .sort((a, b) => b.s[k] - a.s[k])
      .slice(0, 10)
      .map(
        ({ m, s }, j) =>
          j +
          1 +
          ". " +
          clean(m.displayName) +
          " · " +
          ([1, 3].includes(page) ? time(s[k]) : s[k]),
      );
    return send(
      "**Топ Лягушек · " +
        periods[p] +
        "**\n" +
        (lines.join("\n") || "Пока нет данных."),
      [
        tabs,
        row(
          ["XP", "Войс", "Сообщения", "Игры"].map((l, j) => [
            l,
            "top:" + me + ":" + p + ":" + j,
            page === j,
          ]),
        ),
        nav,
      ],
    );
  }
  const stats = (id, a) =>
    [
      "**" + clean(name(id)) + " · " + periods[p] + "**",
      level(a.xp).title + " · " + a.xp + " XP",
      "Войс — " + time(a.voice) + " · подключений " + a.joins,
      "В компании — " + time(a.company) + " · один — " + time(a.solo),
      "Рекорд сессии — " + time(a.session) + " · ночью — " + time(a.night),
      "Без микрофона — " + time(a.muted) + " · стрим — " + time(a.stream),
      "Сообщений — " + a.messages + " · реакций — " + a.reactions,
      "Изображений — " +
        (a.images || 0) +
        " · видео — " +
        (a.videos || 0) +
        " · GIF — " +
        (a.gifs || 0),
      "Рекорд реакций на сообщение — " + a.popular,
      "Лучшая серия — " + a.streak + " дн.",
      "Игры — " + time(a.game),
      ...Object.entries(a.titles)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([k, v]) => clean(k.slice(0, 45)) + " · " + time(v)),
    ].join("\n");
  return send(
    (
      stats(u, s) +
      (cmd === "compare"
        ? "\n\n" + stats(me, store.summary(me, lo))
        : "\nЧастый войс — " + roomName)
    ).slice(0, 1990),
    controls,
  );
}
module.exports = { commands, reply, members, news, clean, since };
