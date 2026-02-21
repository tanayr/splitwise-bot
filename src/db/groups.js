export async function ensureGroup(db, chatId, name) {
  await db.prepare(
    `INSERT INTO groups (telegram_chat_id, name) VALUES (?, ?)
     ON CONFLICT(telegram_chat_id) DO UPDATE SET name = excluded.name`
  ).bind(chatId, name).run();
}

export async function getGroup(db, chatId) {
  return db.prepare('SELECT * FROM groups WHERE telegram_chat_id = ?').bind(chatId).first();
}
