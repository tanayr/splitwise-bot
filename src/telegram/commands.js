import { sendMessage, sendReply } from './api.js';
import { getMembers } from '../db/members.js';
import { getBalances, getOptimalSettlements } from '../db/balances.js';
import { getExpenseHistory, deleteExpense } from '../db/expenses.js';
import { addSettlement } from '../db/settlements.js';
import { formatCurrency } from '../utils/currency.js';

export async function handleCommand(command, message, env) {
  const chatId = String(message.chat.id);
  const token = env.TELEGRAM_BOT_TOKEN;

  switch (command) {
    case '/start':
    case '/help':
      return handleHelp(token, chatId);
    case '/balances':
      return handleBalances(token, chatId, env.DB);
    case '/settle':
      return handleSettle(token, chatId, message, env.DB);
    case '/history':
      return handleHistory(token, chatId, env.DB);
    case '/members':
      return handleMembers(token, chatId, env.DB);
    case '/delete':
      return handleDelete(token, chatId, message, env.DB);
    case '/summary':
      return handleSummary(token, chatId, env.DB);
    default:
      return sendMessage(token, chatId, 'Unknown command. Use /help to see available commands.');
  }
}

async function handleHelp(token, chatId) {
  const text = `🧾 *Splitwise Bot — Expense Tracker*

*➕ Adding Expenses:*
Just type naturally in the group!
• \`food lunch 300\` — ฿300, you paid, split among all
• \`taxi hotel 150\` — ฿150 transport
• \`dinner 1200 paid by @john\` — someone else paid
• \`coffee 80 split @alice @bob\` — split only between 2
• \`beer 400 paid by @rahul split @rahul @tanay\` — custom payer + split

*📋 Multiple Expenses (one per line):*
\`\`\`
food lunch 300
taxi hotel 150
coffee 80
\`\`\`
→ All 3 added at once with a single summary!

*🔀 Splitting Rules:*
• Default = split equally among ALL group members
• Say \`split @name1 @name2\` to split among specific people
• New members are auto-tracked when they join

*📊 Commands:*
/balances — Who owes whom + optimal settlements
/settle @user 500 — Record a ฿500 payment
/history — Last 10 expenses
/delete 5 — Delete expense #5
/members — List group members
/summary — Category & per-person breakdown
/help — This message

*� Tips:*
• Bot ignores normal chat (no numbers = ignored)
• All amounts in Thai Baht (฿) by default
• INR shown alongside (1 THB = ₹2.92)
• Use /balances to see suggested settlements`;

  return sendMessage(token, chatId, text);
}

async function handleBalances(token, chatId, db) {
  const balances = await getBalances(db, chatId);
  if (balances.length === 0) {
    return sendMessage(token, chatId, '✅ All settled up! No outstanding balances.');
  }

  let text = '💰 *Balances*\n\n';
  for (const b of balances) {
    const inr = formatCurrency(Math.abs(b.amount), 'INR');
    if (b.amount > 0) {
      text += `🟢 *${b.from_name}* owes *${b.to_name}*: ฿${b.amount.toFixed(2)} (₹${inr})\n`;
    }
  }

  const settlements = await getOptimalSettlements(db, chatId);
  if (settlements.length > 0) {
    text += '\n📋 *Suggested Settlements:*\n';
    for (const s of settlements) {
      const inr = formatCurrency(s.amount, 'INR');
      text += `→ ${s.from} pays ${s.to}: ฿${s.amount.toFixed(2)} (₹${inr})\n`;
    }
  }

  return sendMessage(token, chatId, text);
}

async function handleSettle(token, chatId, message, db) {
  const text = message.text.trim();
  const parts = text.split(/\s+/);
  // /settle @username 500
  if (parts.length < 3) {
    return sendMessage(token, chatId, 'Usage: `/settle @username amount`\nExample: `/settle @john 500`');
  }

  const targetName = parts[1].replace('@', '');
  const amount = parseFloat(parts[2]);
  if (isNaN(amount) || amount <= 0) {
    return sendMessage(token, chatId, '❌ Invalid amount.');
  }

  const members = await getMembers(db, chatId);
  const fromMember = members.find(m => m.telegram_user_id === String(message.from.id));
  const toMember = members.find(m =>
    m.username?.toLowerCase() === targetName.toLowerCase() ||
    m.display_name.toLowerCase() === targetName.toLowerCase()
  );

  if (!fromMember || !toMember) {
    return sendMessage(token, chatId, '❌ Could not find one of the members.');
  }

  await addSettlement(db, chatId, fromMember.id, toMember.id, amount);
  const inr = formatCurrency(amount, 'INR');
  return sendMessage(token, chatId,
    `✅ *Settlement Recorded*\n${fromMember.display_name} paid ${toMember.display_name}: ฿${amount.toFixed(2)} (₹${inr})`
  );
}

async function handleHistory(token, chatId, db) {
  const expenses = await getExpenseHistory(db, chatId, 10);
  if (expenses.length === 0) {
    return sendMessage(token, chatId, '📭 No expenses recorded yet.');
  }

  let text = '📜 *Recent Expenses*\n\n';
  for (const e of expenses) {
    const inr = formatCurrency(e.amount, 'INR');
    text += `#${e.id} | ${e.description} | ฿${e.amount.toFixed(2)} (₹${inr}) | by ${e.paid_by_name}\n`;
  }
  text += '\nUse `/delete <id>` to remove an expense.';
  return sendMessage(token, chatId, text);
}

async function handleMembers(token, chatId, db) {
  const members = await getMembers(db, chatId);
  if (members.length === 0) {
    return sendMessage(token, chatId, '👥 No members yet. Add the bot to a group!');
  }

  let text = '👥 *Group Members*\n\n';
  for (const m of members) {
    const tag = m.username ? `@${m.username}` : '';
    text += `• ${m.display_name} ${tag}\n`;
  }
  return sendMessage(token, chatId, text);
}

async function handleDelete(token, chatId, message, db) {
  const parts = message.text.trim().split(/\s+/);
  if (parts.length < 2) {
    return sendMessage(token, chatId, 'Usage: `/delete <expense_id>`');
  }
  const expenseId = parseInt(parts[1]);
  if (isNaN(expenseId)) {
    return sendMessage(token, chatId, '❌ Invalid expense ID.');
  }

  const deleted = await deleteExpense(db, chatId, expenseId);
  if (deleted) {
    return sendMessage(token, chatId, `🗑️ Expense #${expenseId} deleted.`);
  }
  return sendMessage(token, chatId, '❌ Expense not found or already deleted.');
}

async function handleSummary(token, chatId, db) {
  const expenses = await getExpenseHistory(db, chatId, 1000);
  if (expenses.length === 0) {
    return sendMessage(token, chatId, '📭 No expenses to summarize.');
  }

  let totalTHB = 0;
  const byCategory = {};
  const byPayer = {};

  for (const e of expenses) {
    totalTHB += e.amount;
    const cat = e.category || 'Other';
    byCategory[cat] = (byCategory[cat] || 0) + e.amount;
    byPayer[e.paid_by_name] = (byPayer[e.paid_by_name] || 0) + e.amount;
  }

  const totalINR = formatCurrency(totalTHB, 'INR');
  let text = `📊 *Trip Summary*\n\n`;
  text += `💰 Total: ฿${totalTHB.toFixed(2)} (₹${totalINR})\n`;
  text += `📝 ${expenses.length} expenses\n\n`;

  text += `*By Category:*\n`;
  for (const [cat, amt] of Object.entries(byCategory).sort((a, b) => b[1] - a[1])) {
    text += `• ${cat}: ฿${amt.toFixed(2)} (₹${formatCurrency(amt, 'INR')})\n`;
  }

  text += `\n*By Payer:*\n`;
  for (const [name, amt] of Object.entries(byPayer).sort((a, b) => b[1] - a[1])) {
    text += `• ${name}: ฿${amt.toFixed(2)} (₹${formatCurrency(amt, 'INR')})\n`;
  }

  return sendMessage(token, chatId, text);
}
