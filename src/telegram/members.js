import { ensureMember } from '../db/members.js';
import { ensureGroup } from '../db/groups.js';
import { sendMessage } from './api.js';

export async function handleNewMembers(message, env) {
  const chatId = String(message.chat.id);
  const token = env.TELEGRAM_BOT_TOKEN;

  await ensureGroup(env.DB, chatId, message.chat.title || 'Unnamed Group');

  const newMembers = message.new_chat_members || [];
  const addedNames = [];

  for (const user of newMembers) {
    // Skip bots (except our own bot being added)
    if (user.is_bot) continue;

    await ensureMember(env.DB, chatId, user);
    addedNames.push(user.first_name);
  }

  if (addedNames.length > 0) {
    const names = addedNames.join(', ');
    await sendMessage(token, chatId,
      `👋 Welcome ${names}! You've been added to expense tracking.\n\nType /help to see how to use the bot.`
    );
  }
}
