export async function addExpense(db, data) {
  const { chatId, description, category, amount, currency, paidByMemberId, createdByTelegramId, splitMemberIds } = data;

  const result = await db.prepare(
    `INSERT INTO expenses (telegram_chat_id, description, category, amount, currency, paid_by_member_id, created_by_telegram_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(chatId, description, category, amount, currency || 'THB', paidByMemberId, createdByTelegramId).run();

  const expenseId = result.meta?.last_row_id;
  if (!expenseId) throw new Error('Failed to insert expense');

  // Create splits
  const splitAmount = amount / splitMemberIds.length;
  const stmt = db.prepare(
    'INSERT INTO splits (expense_id, member_id, amount) VALUES (?, ?, ?)'
  );

  const batch = splitMemberIds.map(memberId =>
    stmt.bind(expenseId, memberId, splitAmount)
  );
  await db.batch(batch);

  return { id: expenseId, amount, splitAmount, splitCount: splitMemberIds.length };
}

export async function getExpenseHistory(db, chatId, limit = 10) {
  const result = await db.prepare(
    `SELECT e.*, m.display_name as paid_by_name
     FROM expenses e
     JOIN members m ON e.paid_by_member_id = m.id
     WHERE e.telegram_chat_id = ?
     ORDER BY e.created_at DESC
     LIMIT ?`
  ).bind(chatId, limit).all();
  return result.results || [];
}

export async function deleteExpense(db, chatId, expenseId) {
  // Delete splits first
  await db.prepare('DELETE FROM splits WHERE expense_id = ?').bind(expenseId).run();

  const result = await db.prepare(
    'DELETE FROM expenses WHERE id = ? AND telegram_chat_id = ?'
  ).bind(expenseId, chatId).run();

  return result.meta?.changes > 0;
}

export async function getExpenseById(db, expenseId) {
  return db.prepare('SELECT * FROM expenses WHERE id = ?').bind(expenseId).first();
}
