const { D, week } = require("./stats.cjs");

async function catchUp(db, now, publish) {
  const span = 7 * D;
  for (let end = week(db.start) + span; end <= now; end += span) {
    const key = "week" + end;
    if (db.get(key) === "sent") continue;
    await publish(key, Math.max(db.start, end - span), end);
    if (db.get(key) !== "sent") break;
  }
}

// A crash can happen between Discord accepting the post and our SQLite commit.
async function alreadyPosted(channel, author, marker, since) {
  let before;
  while (true) {
    const page = await channel.messages.fetch({ limit: 100, before, cache: false });
    if (page.some(m => m.author.id === author && m.content.endsWith(marker)))
      return true;
    if (page.size < 100 || page.last().createdTimestamp < since) return false;
    before = page.last().id;
  }
}

module.exports = { catchUp, alreadyPosted };
