import { handleCommand } from './commands.js';
import { handleNewMembers } from './members.js';
import { parseExpenseWithAI } from '../gemini/parser.js';
import { addExpense } from '../db/expenses.js';
import { getMembers, ensureMember } from '../db/members.js';
import { ensureGroup } from '../db/groups.js';
import { sendMessage, sendReply } from './api.js';
import { formatCurrency } from '../utils/currency.js';

const COMMANDS = ['/start', '/help', '/balances', '/settle', '/history', '/members', '/delete', '/summary'];

export async function handleTelegramUpdate(update, env) {
  console.log('[BOT] Received update:', JSON.stringify(update).slice(0, 500));

  // Handle new members joining the group
  if (update.message?.new_chat_members) {
    console.log('[BOT] New members detected');
    await handleNewMembers(update.message, env);
    return;
  }

  const message = update.message;
  if (!message || !message.text) {
    console.log('[BOT] No message text, skipping');
    return;
  }

  const chatId = String(message.chat.id);
  const chatType = message.chat.type;
  const isGroup = chatType === 'group' || chatType === 'supergroup';
  const fromUser = message.from?.first_name || 'unknown';

  console.log(`[BOT] Chat: ${chatId} (${chatType}) | From: ${fromUser} | Text: "${message.text}"`);

  // Ensure group and member exist
  if (isGroup) {
    await ensureGroup(env.DB, chatId, message.chat.title || 'Unnamed Group');
    if (message.from) {
      await ensureMember(env.DB, chatId, message.from);
    }
  }

  const text = message.text.trim();

  // Handle commands (works in both group and DM)
  if (text.startsWith('/')) {
    const command = text.split(' ')[0].split('@')[0].toLowerCase();
    console.log(`[BOT] Command detected: ${command}`);
    if (COMMANDS.includes(command)) {
      await handleCommand(command, message, env);
      return;
    }
  }

  // For group chats: try to parse as expense (smart mode)
  if (isGroup) {
    await tryParseExpense(message, env);
  } else {
    // DM: tell user to use in a group
    await sendMessage(env.TELEGRAM_BOT_TOKEN, chatId,
      'Add me to a group chat to start tracking expenses! Use /help for info.'
    );
  }
}

async function tryParseExpense(message, env) {
  const chatId = String(message.chat.id);
  const fullText = message.text.trim();

  if (fullText.length < 3) {
    console.log('[BOT] Message too short, skipping');
    return;
  }
  if (!/\d/.test(fullText)) {
    console.log('[BOT] No digits in message, skipping smart parse');
    return;
  }

  try {
    const members = await getMembers(env.DB, chatId);
    if (members.length === 0) return;

    const memberNames = members.map(m => ({
      id: m.id,
      name: m.display_name,
      username: m.username,
    }));

    // Split by newlines, filter lines that have digits
    const lines = fullText.split('\n').map(l => l.trim()).filter(l => l.length >= 3 && /\d/.test(l));
    if (lines.length === 0) return;

    console.log(`[BOT] Parsing ${lines.length} expense line(s)...`);

    const results = [];
    for (const line of lines) {
      const result = await parseSingleExpense(line, members, memberNames, message, env);
      if (result) results.push(result);
    }

    if (results.length === 0) return;

    const reply = buildExpenseReply(results);
    const sendResult = await sendReply(env.TELEGRAM_BOT_TOKEN, chatId, message.message_id, reply);
    console.log('[BOT] Expense reply sent:', JSON.stringify(sendResult).slice(0, 300));
  } catch (err) {
    console.error('[BOT] Parse expense error:', err.message, err.stack);
  }
}

async function parseSingleExpense(line, members, memberNames, message, env) {
  const chatId = String(message.chat.id);

  const parsed = await parseExpenseWithAI(env.GEMINI_API_KEY, line, memberNames, message.from);
  console.log(`[BOT] Gemini result for "${line}":`, JSON.stringify(parsed));
  if (!parsed || !parsed.is_expense) return null;

  let payerMember = null;
  if (parsed.paid_by_username) {
    payerMember = members.find(m =>
      m.username?.toLowerCase() === parsed.paid_by_username.toLowerCase()
    );
  }
  if (!payerMember && parsed.paid_by_name) {
    payerMember = members.find(m =>
      m.display_name.toLowerCase() === parsed.paid_by_name.toLowerCase()
    );
  }
  if (!payerMember) {
    payerMember = members.find(m => m.telegram_user_id === String(message.from.id));
  }
  if (!payerMember) return null;

  let splitMembers = members;
  if (parsed.split_among && parsed.split_among.length > 0) {
    const selected = parsed.split_among
      .map(name => members.find(m =>
        m.display_name.toLowerCase() === name.toLowerCase() ||
        m.username?.toLowerCase() === name.toLowerCase()
      ))
      .filter(Boolean);
    if (selected.length > 0) splitMembers = selected;
  }

  await addExpense(env.DB, {
    chatId,
    description: parsed.description || line,
    category: parsed.category || null,
    amount: parsed.amount,
    currency: parsed.currency || 'THB',
    paidByMemberId: payerMember.id,
    createdByTelegramId: String(message.from.id),
    splitMemberIds: splitMembers.map(m => m.id),
  });

  return {
    description: parsed.description || line,
    amount: parsed.amount,
    category: parsed.category,
    payer: payerMember.display_name,
    splitCount: splitMembers.length,
  };
}

function buildExpenseReply(results) {
  if (results.length === 1) {
    const r = results[0];
    const inr = formatCurrency(r.amount, 'INR');
    const splitInr = formatCurrency(r.amount / r.splitCount, 'INR');
    let reply = `✅ *Expense Added*\n`;
    reply += `📝 ${r.description}\n`;
    reply += `💰 ฿${r.amount.toFixed(2)} (₹${inr})\n`;
    reply += `💳 Paid by: ${r.payer}\n`;
    reply += `👥 Split among ${r.splitCount}: ฿${(r.amount / r.splitCount).toFixed(2)} (₹${splitInr}) each\n`;
    if (r.category) reply += `🏷️ Category: ${r.category}`;
    return reply;
  }

  let totalTHB = 0;
  let reply = `✅ *${results.length} Expenses Added*\n\n`;
  results.forEach((r, i) => {
    totalTHB += r.amount;
    const inr = formatCurrency(r.amount, 'INR');
    const cat = r.category ? ` [${r.category}]` : '';
    reply += `${i + 1}. ${r.description} → ฿${r.amount.toFixed(2)} (₹${inr}) by ${r.payer}${cat}\n`;
  });
  const totalInr = formatCurrency(totalTHB, 'INR');
  reply += `\n💰 *Total: ฿${totalTHB.toFixed(2)} (₹${totalInr})*`;
  return reply;
}
