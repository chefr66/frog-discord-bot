process.env.FROG_ROLE_ID = "test-role";
process.env.JOURNAL_CHANNEL_ID = "test-journal";
const test = require("node:test"),
  assert = require("node:assert/strict");
const { Store, H, D, week, day, awards } = require("./stats.cjs");
const { commands, reply, since } = require("./commands.cjs");
const { paper, card } = require("./views.cjs");
const t = Date.parse("2026-12-20T20:59:50Z");
const room = (...names) =>
  new Map(
    names.map((u) => [
      u,
      { room: "a", game: "Dota 2", mute: true, stream: true },
    ]),
  );
test("midnight, peers, mute, no gap credit", () => {
  const db = new Store(":memory:", t);
  db.live = room("1", "2");
  db.tick(t + 20000, room("1"));
  db.tick(t + 30000, room("1"));
  db.tick(t + 4 * H, room("1"));
  const a = db.summary("1");
  assert.equal(a.voice, 30000);
  assert.equal(a.peers["2"], 20000);
  assert.equal(a.solo, 10000);
  assert.equal(a.muted, 30000);
  assert.equal(a.stream, 30000);
  assert.equal(a.dota, 30000);
  assert.equal(db.summary("1", since(0, t + 20000)).voice, 20000);
  assert.equal(a.days, 2);
  assert.equal(a.streak, 2);
  db.tick(t + 4 * H + 10000, new Map());
  assert.equal(db.summary("1").session, 30000);
});
test("Sunday 21 Moscow and Monday midnight", () => {
  const w = Date.parse("2026-12-20T18:00Z");
  assert.equal(week(w), w);
  assert.equal(week(w - 1), w - 7 * D);
  assert.equal(since(1, t + 10000), t + 10000);
  assert.equal(since(2, t), Date.parse("2026-11-30T21:00Z"));
});
test("duplicates, self reactions, historical messages, XP cooldown, awards survive restart", () => {
  const fs = require("node:fs"),
    path = require("node:path");
  const folder = fs.mkdtempSync(
      path.join(require("node:os").tmpdir(), "frog-"),
    ),
    file = path.join(folder, "db");
  let db = new Store(file, t);
  db.message("a", "1", t - 1);
  db.message("a", "2", t, { media: 1 });
  db.message("a", "2", t);
  db.message("a", "3", t + 500);
  db.reaction("2", "a", t);
  db.reaction("2", "b", t);
  db.reaction("2", "b", t);
  const a = db.summary("a");
  assert.equal(a.messages, 2);
  assert.equal(a.xp, 32);
  assert.equal(a.popular, 1);
  assert.equal(db.grant("a", t).length, 1);
  db.db.close();
  db = new Store(file, t + H);
  assert.equal(db.start, t);
  assert.equal(db.grant("a", t + H).length, 0);
  assert.equal(db.summary("a").xp, 82);
  db.db.close();
  fs.unlinkSync(file);
  fs.rmdirSync(folder);
});
test("exact threshold, interrupted session, midnight and paper", () => {
  const db = new Store(":memory:", t);
  db.live = room("a");
  for (let i = 1; i <= 120; i++) db.tick(t + i * 30000, room("a"));
  assert.equal(db.summary("a").voice, H);
  assert.ok(db.grant("a", t + H).some((b) => b.name === "Одинокая жаба"));
  assert.equal(db.grant("a", t + H).length, 0);
  assert.equal(awards.length, new Set(awards.map((a) => a.name)).size);
  assert.match(
    paper([{ name: "test", id: "a", s: db.summary("a") }], t, t + H),
    /Dota 2/,
  );
});
test("all commands, frog privacy, PNG", async () => {
  const db = new Store(":memory:", t);
  db.join("a", t);
  db.message("a", "m", t);
  db.grant("a", t);
  const users = new Map(
    ["a", "b"].map((id) => [
      id,
      {
        id,
        displayName: id,
        displayAvatarURL: () => null,
        user: { bot: false },
        roles: { cache: new Set([process.env.FROG_ROLE_ID]) },
      },
    ]),
  );
  const i = {
    guild: { members: { cache: users }, channels: { cache: new Map() } },
    user: { id: "a" },
    member: users.get("a"),
    isButton: () => false,
    options: { getUser: () => i.commandName === "compare" ? users.get("b") : null },
    deferUpdate: async () => {},
    deferReply: async () => {},
    editReply: (m) => m,
  };
  const pending = new Set();
  function check(v) {
    const buttons = v.components.flatMap(r => r.components);
    const ids = buttons.map(b => b.custom_id);
    assert.equal(new Set(ids).size, ids.length, ids.join(", "));
    assert.ok(ids.every(id => id.length <= 100));
    assert.ok(v.content.length <= 2000);
    for (const id of ids) pending.add(id);
  }
  for (const c of commands) {
    i.commandName = c.name;
    const v = await reply(i, db);
    assert.ok(v.content);
    check(v);
    if (c.name === "profile")
      assert.equal(v.files[0].attachment.toString("ascii", 1, 4), "PNG");
  }
  for (const customId of pending) {
    const result = await reply({ ...i, customId, isButton: () => true }, db);
    check(result);
    if (customId.startsWith("cards:"))
      assert.equal(result.files[0].attachment.toString("ascii", 1, 4), "PNG");
  }
  assert.ok(pending.has("cards:a:3:1"));
  assert.ok(pending.size >= 40);
  i.commandName = "stats";
  i.options.getUser = () => users.get("b");
  db.set("hiddenb", "1");
  assert.match((await reply(i, db)).content, /недоступен/);
});
test("51 award thresholds, one grant per user, no repeat XP", () => {
  const db = new Store(":memory:", t);
  assert.equal(awards.length, 51);
  for (const a of awards) {
    const u = a.name;
    db.cache.set(u, { [a.key]: a.limit - 1 });
    assert.ok(!db.grant(u, t).includes(a));
    db.cache.set(u, { [a.key]: a.limit });
    assert.ok(db.grant(u, t).includes(a), a.name);
    db.cache.set(u, { [a.key]: a.limit + 1 });
    assert.deepEqual(db.grant(u, t), []);
    assert.equal(db.badges(u).filter(b => b.name === a.name).length, 1);
  }
});
test("real event chain: join, messages, reactions, game, company and solo", () => {
  const db = new Store(":memory:", t);
  db.join("a",t);
  db.message("a","m1",t,{images:2,media:1});
  db.message("a","m1",t,{images:2,media:1});
  for(let n=0;n<10;n++) db.reaction("m1","user"+n,t);
  db.live=room("a","b","c","d","e");
  db.tick(t+15000,room("a"));
  db.tick(t+30000,new Map());
  const s=db.summary("a");
  assert.equal(s.images,2);
  assert.equal(s.messages,1);
  assert.equal(s.popular,10);
  assert.equal(s.company,15000);
  assert.equal(s.solo,15000);
  assert.equal(s.peers.b,15000);
  assert.equal(s.stream,30000);
  assert.equal(s.game,30000);
  const won=db.grant("a",t+30000);
  assert.deepEqual(won.map(a=>a.name).sort(),["Первый квак","Подал голос","Заметили","Народное признание","Последний герой"].sort());
  assert.equal(db.summary("a").xp,s.xp+won.reduce((n,a)=>n+a.xp,0));
  assert.deepEqual(db.grant("a",t+60000),[]);
});
const { catchUp, alreadyPosted } = require("./weekly.cjs");
test("Sunday 21:00 Moscow, missed weeks, restart and retry", async () => {
  const end = Date.parse("2026-12-27T18:00Z");
  const span = 7 * D;
  const db = new Store(":memory:", end - D);
  const sent = [];
  const publish = async (key, start, stop) => {
    sent.push([start, stop]);
    db.set(key, "sent");
  };
  await catchUp(db, end - 1, publish);
  assert.deepEqual(sent, []);
  await catchUp(db, end + H, publish);
  assert.deepEqual(sent, [[end - D, end]]);
  await catchUp(db, end + 3 * span, async () => {});
  assert.equal(sent.length, 1);
  await assert.rejects(catchUp(db, end + 3 * span, async () => { throw Error("offline"); }));
  await catchUp(db, end + 3 * span, publish);
  await catchUp(db, end + 3 * span + D, publish);
  assert.deepEqual(sent.slice(1), [0,1,2].map(n => [end + n * span, end + (n+1)*span]));
  const exact = new Store(":memory:",end);
  await catchUp(exact,end,publish);
  assert.equal(sent.length,4);
});
test("find accepted issue beyond 100 messages after interrupted delivery", async () => {
  const { Collection } = require("discord.js");
  const channel = { messages: { fetch: async ({before}) => {
    if (before) return new Collection([["old", {author:{id:"bot"},content:"text\n-# week1"}]]);
    return new Collection(Array.from({length:100},(_,id)=>[id,{id,createdTimestamp:123,author:{id:"other"},content:"-# week1"}]));
  }}};
  assert.equal(await alreadyPosted(channel,"bot","-# week1",1),true);
  assert.equal(await alreadyPosted(channel,"bot","-# week2",1),false);
});
test("weekly newspaper renders a full-size PNG with and without activity",()=>{
  const {newspaper}=require("./newspaper.cjs");
  const db=new Store(":memory:",t);
  db.live=room("a","b");
  db.tick(t+30000,new Map());
  for(const rows of [[],db.users().map(id=>({id,name:"Лягушка ".repeat(5),s:db.summary(id)}))]){
    const png=newspaper(rows,t,t+30000);
    assert.equal(png.toString("ascii",1,4),"PNG");
    assert.equal(png.readUInt32BE(16),1440);
    assert.equal(png.readUInt32BE(20),1610);
    assert.ok(png.length<8*1024*1024);
  }
});
test("all award cards render with conditions and a distinct test caption",()=>{
 const {awardFile,condition}=require("./award.cjs");
 for(const a of awards){
  assert.ok(condition(a),a.name);
  const card=awardFile("Лягушка".repeat(5),a,t);
  assert.equal(card.attachment.readUInt32BE(16),1200);
  assert.equal(card.attachment.readUInt32BE(20),540);
  assert.ok(card.description.includes(a.name));
  assert.ok(card.description.includes("+"+a.xp+" XP"));
 }
 assert.match(awardFile("Образец",awards[0],t,true).description,/Без начисления/);
});

test("offline departures survive failed delivery and are reported once", async () => {
  const { reconcile, trackMember, reportLeaves } = require("./notices.cjs");
  const { Collection } = require("discord.js");
  const db = new Store(":memory:", t);
  const member = id => ({ id, user: { username: id } });
  const cache = new Map([["bot", member("bot")], ["live", member("live")]]);
  const rules = new Collection([["g", { id: "g", deny: new Set(["ViewChannel"]), allow: new Set() }]]);
  const channel = { permissionOverwrites: { cache: rules } };
  const guild = { id: "g", available: true, client: { user: { id: "bot" } },
    members: { cache }, memberCount: 2, channels: { cache: new Map() } };
  assert.ok(reconcile(db, guild, cache));
  trackMember(db, member("live"), false);
  trackMember(db, member("gone"), true);
  cache.delete("live");
  assert.equal(reconcile(db, guild, cache), false);
  guild.memberCount = 1;
  assert.ok(reconcile(db, guild, cache));
  await assert.rejects(reportLeaves(db, guild), /Unsafe/);
  const sent = [];
  guild.channels.cache.set(process.env.JOURNAL_CHANNEL_ID, channel);
  channel.send = message => sent.push(message);
  await reportLeaves(db, guild);
  reconcile(db, guild, cache);
  await reportLeaves(db, guild);
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /<@gone>/);
  assert.deepEqual(sent[0].allowedMentions.parse, []);
  db.db.close();
});

test("panel awards, revocation, XP and automatic grants", context => {
  const {editBadge}=require("./badge-admin.cjs");
  const fs=require("node:fs"),path=require("node:path");
  const tmp=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"badge-test-"));
  const file=path.join(tmp,"stats.sqlite");
  const store=new Store(file,t);
  const panel=new (require("node:sqlite").DatabaseSync)(file);
  context.after(()=>{
    panel.close();
    store.db.close();
    fs.unlinkSync(file);
    fs.rmdirSync(tmp);
  });
  const u="100000000000000001";
  const i=awards.findIndex(a=>a.key==="messages" && a.limit===1);
  store.set("roster",JSON.stringify({[u]:"test"}));
  store.message(u,"123",t);
  const edit=(action,time=0)=>editBadge(panel,u,i,action,time);
  assert.equal(edit("give"),true);
  assert.equal(edit("give"),false);
  assert.equal(panel.isTransaction,false);
  const badge=store.badges(u)[0];
  const before=store.summary(u).xp;
  assert.equal(edit("remove",1),false);
  assert.equal(edit("remove",badge.t),true);
  assert.equal(store.summary(u).xp,before-badge.xp);
  assert.equal(store.grant(u,t).length,0);
  assert.equal(edit("give"),true);
  store.set("hidden"+u,"1");
  assert.equal(edit("remove",store.badges(u)[0].t),false);
});
