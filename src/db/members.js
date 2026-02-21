export async function ensureMember(db, chatId, telegramUser) {
  const displayName = telegramUser.first_name + (telegramUser.last_name ? ` ${telegramUser.last_name}` : '');
  const username = telegramUser.username || null;
  const userId = String(telegramUser.id);

  await db.prepare(
    `INSERT INTO members (telegram_user_id, telegram_chat_id, display_name, username)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(telegram_user_id, telegram_chat_id) DO UPDATE SET
       display_name = excluded.display_name,
       username = excluded.username,
       active = 1`
  ).bind(userId, chatId, displayName, username).run();
}

export async function getMembers(db, chatId) {
  const result = await db.prepare(
    'SELECT * FROM members WHERE telegram_chat_id = ? AND active = 1 ORDER BY joined_at'
  ).bind(chatId).all();
  return result.results || [];
}

export async function getMemberById(db, memberId) {
  return db.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first();
}

export async function getMemberByTelegramId(db, chatId, telegramUserId) {
  return db.prepare(
    'SELECT * FROM members WHERE telegram_chat_id = ? AND telegram_user_id = ?'
  ).bind(chatId, String(telegramUserId)).first();
}
