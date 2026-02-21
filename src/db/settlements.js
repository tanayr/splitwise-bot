export async function addSettlement(db, chatId, fromMemberId, toMemberId, amount, currency = 'THB') {
  await db.prepare(
    `INSERT INTO settlements (telegram_chat_id, from_member_id, to_member_id, amount, currency)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(chatId, fromMemberId, toMemberId, amount, currency).run();
}

export async function getSettlements(db, chatId) {
  const result = await db.prepare(
    `SELECT s.*, 
       f.display_name as from_name, 
       t.display_name as to_name
     FROM settlements s
     JOIN members f ON s.from_member_id = f.id
     JOIN members t ON s.to_member_id = t.id
     WHERE s.telegram_chat_id = ?
     ORDER BY s.created_at DESC`
  ).bind(chatId).all();
  return result.results || [];
}
