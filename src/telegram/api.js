const TELEGRAM_API = 'https://api.telegram.org/bot';

export async function sendMessage(token, chatId, text, parseMode = 'Markdown') {
  const url = `${TELEGRAM_API}${token}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: parseMode,
    }),
  });
  return resp.json();
}

export async function sendReply(token, chatId, replyToId, text, parseMode = 'Markdown') {
  const url = `${TELEGRAM_API}${token}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: parseMode,
      reply_to_message_id: replyToId,
    }),
  });
  return resp.json();
}

export async function sendMessageWithKeyboard(token, chatId, text, keyboard, parseMode = 'Markdown') {
  const url = `${TELEGRAM_API}${token}/sendMessage`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: parseMode,
      reply_markup: { inline_keyboard: keyboard },
    }),
  });
  return resp.json();
}
