const { escapeMarkdown } = require("discord.js");
const journal = process.env.JOURNAL_CHANNEL_ID, chat = process.env.CHAT_CHANNEL_ID;

async function admin(guild, content) {
  const channel = guild.channels.cache.get(journal);
  const rules = channel?.permissionOverwrites.cache;
  if (!rules?.get(guild.id)?.deny.has("ViewChannel") ||
      rules.some(r => r.id !== guild.client.user.id && r.allow.has("ViewChannel")))
    throw Error("Unsafe admin channel");
  await channel.send({ content, allowedMentions: { parse: [] } });
}

function welcome(member) {
  return member.guild.channels.cache.get(chat).send({
    content: `🐸 Плюх! <@${member.id}>, добро пожаловать в болото!\nКак тебя зовут и во что играешь? Напиши в чат и получишь достижение **«Подал голос»**. За первый заход в войс дадим **«Первый квак»**.\nТвоя карточка — \`/profile\`, все награды — \`/achievements\`.`,
    allowedMentions: { parse: [], users: [member.id] },
  });
}

function left(member) {
  return admin(member.guild, `👋 Сервер покинул <@${member.id}> · ${escapeMarkdown(member.user.username)} · ID ${member.id}`);
}

function trackMember(db, member, joined) {
  const roster = JSON.parse(db.get("roster") || "{}");
  if (joined) roster[member.id] = member.user.username;
  else delete roster[member.id];
  db.set("roster", JSON.stringify(roster));
}

function reconcile(db, guild, fetched) {
  const current = guild.members.cache;
  if (!guild.available || current.size !== guild.memberCount ||
      fetched.size !== current.size || !current.has(guild.client.user.id) ||
      [...fetched.keys()].some(id => !current.has(id))) return false;
  const previous = JSON.parse(db.get("roster") || "{}");
  const pending = JSON.parse(db.get("offlineLeaves") || "[]");
  for (const [id, name] of Object.entries(previous))
    if (!current.has(id)) pending.push([id, name]);
  db.tx(() => {
    db.set("offlineLeaves", JSON.stringify(pending));
    db.set("roster", JSON.stringify(Object.fromEntries(
      Array.from(current, ([id, m]) => [id, m.user.username]),
    )));
  });
  return true;
}

async function reportLeaves(db, guild) {
  let pending = JSON.parse(db.get("offlineLeaves") || "[]");
  while (pending.length) {
    const [id, name] = pending[0];
    await admin(guild, `👋 Пока бот был офлайн, сервер покинул <@${id}> · ${escapeMarkdown(name)} · ID ${id}`);
    pending = JSON.parse(db.get("offlineLeaves"));
    pending.shift();
    db.set("offlineLeaves", JSON.stringify(pending));
  }
}

function awarded(guild, id, badges) {
  const list = badges.map(b => `**${b.name}** (+${b.xp} XP)`).join(", ");
  return admin(guild, `🏅 <@${id}> · ID ${id}\n${list}`);
}

module.exports = { welcome, left, awarded, trackMember, reconcile, reportLeaves };
