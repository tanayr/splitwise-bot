import { getMembers } from './members.js';

export async function getBalances(db, chatId) {
  const members = await getMembers(db, chatId);
  if (members.length === 0) return [];

  // Calculate net balance for each member
  // Positive = others owe them, Negative = they owe others
  const netBalances = {};
  for (const m of members) {
    netBalances[m.id] = { name: m.display_name, amount: 0 };
  }

  // What each person paid
  const expenses = await db.prepare(
    `SELECT paid_by_member_id, SUM(amount) as total_paid
     FROM expenses WHERE telegram_chat_id = ? GROUP BY paid_by_member_id`
  ).bind(chatId).all();

  for (const e of (expenses.results || [])) {
    if (netBalances[e.paid_by_member_id]) {
      netBalances[e.paid_by_member_id].amount += e.total_paid;
    }
  }

  // What each person owes (their split share)
  const splits = await db.prepare(
    `SELECT s.member_id, SUM(s.amount) as total_owed
     FROM splits s
     JOIN expenses e ON s.expense_id = e.id
     WHERE e.telegram_chat_id = ?
     GROUP BY s.member_id`
  ).bind(chatId).all();

  for (const s of (splits.results || [])) {
    if (netBalances[s.member_id]) {
      netBalances[s.member_id].amount -= s.total_owed;
    }
  }

  // Account for settlements
  const settlementsFrom = await db.prepare(
    `SELECT from_member_id, SUM(amount) as total
     FROM settlements WHERE telegram_chat_id = ? GROUP BY from_member_id`
  ).bind(chatId).all();

  for (const s of (settlementsFrom.results || [])) {
    if (netBalances[s.from_member_id]) {
      netBalances[s.from_member_id].amount += s.total;
    }
  }

  const settlementsTo = await db.prepare(
    `SELECT to_member_id, SUM(amount) as total
     FROM settlements WHERE telegram_chat_id = ? GROUP BY to_member_id`
  ).bind(chatId).all();

  for (const s of (settlementsTo.results || [])) {
    if (netBalances[s.to_member_id]) {
      netBalances[s.to_member_id].amount -= s.total;
    }
  }

  // Convert net balances to pairwise debts
  return computeDebts(netBalances);
}

function computeDebts(netBalances) {
  const debts = [];
  const entries = Object.entries(netBalances);

  // Find who owes and who is owed
  const debtors = []; // negative balance = they owe
  const creditors = []; // positive balance = they are owed

  for (const [id, data] of entries) {
    if (data.amount < -0.01) {
      debtors.push({ id, name: data.name, amount: Math.abs(data.amount) });
    } else if (data.amount > 0.01) {
      creditors.push({ id, name: data.name, amount: data.amount });
    }
  }

  // Sort for optimal matching
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  // Greedy matching
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    if (amount > 0.01) {
      debts.push({
        from_name: debtors[i].name,
        to_name: creditors[j].name,
        amount: Math.round(amount * 100) / 100,
      });
    }
    debtors[i].amount -= amount;
    creditors[j].amount -= amount;
    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }

  return debts;
}

export async function getOptimalSettlements(db, chatId) {
  const debts = await getBalances(db, chatId);
  return debts.map(d => ({
    from: d.from_name,
    to: d.to_name,
    amount: d.amount,
  }));
}
