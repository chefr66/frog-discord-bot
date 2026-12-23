const { awards } = require("./stats.cjs");

function editBadge(db, id, index, action, timestamp) {
  const award = awards[index];
  if (!award || !["give","remove"].includes(action)) return false;
  db.exec("PRAGMA busy_timeout=3000; BEGIN IMMEDIATE");
  try {
    const meta = db.prepare("SELECT v FROM meta WHERE k=?");
    const roster = JSON.parse(meta.get("roster")?.v || meta.get("panelNames")?.v || "{}");
    if (!Object.hasOwn(roster,id) || meta.get("hidden"+id)?.v) return false;
    // The bot may already be running with an older copy of the grant logic.
    db.exec(`CREATE TABLE IF NOT EXISTS revoked_badges(
      u TEXT, name TEXT, PRIMARY KEY(u,name));
      CREATE TRIGGER IF NOT EXISTS respect_revoked_badges BEFORE INSERT ON badges
      WHEN EXISTS(SELECT 1 FROM revoked_badges WHERE u=NEW.u AND name=NEW.name)
      BEGIN SELECT RAISE(IGNORE); END;`);
    const name = award.name;
    if (action==="remove") {
      if (!db.prepare("DELETE FROM badges WHERE u=? AND name=? AND t=?").run(id,name,timestamp).changes) return false;
      db.prepare("INSERT INTO revoked_badges VALUES(?,?)").run(id,name);
    } else {
      db.prepare("DELETE FROM revoked_badges WHERE u=? AND name=?").run(id,name);
      if (!db.prepare("INSERT OR IGNORE INTO badges VALUES(?,?,?,?)").run(id,name,Date.now(),award.xp).changes) return false;
    }
    db.exec("COMMIT");
    return true;
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
module.exports = { editBadge };
