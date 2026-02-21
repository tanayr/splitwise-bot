const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

function buildPrompt(text, members, sender) {
  const memberList = members.map(m => {
    const tag = m.username ? `(@${m.username})` : '';
    return `- ID: ${m.id}, Name: "${m.name}" ${tag}`;
  }).join('\n');

  const senderInfo = sender
    ? `Sender: "${sender.first_name}" (username: @${sender.username || 'none'}, ID: ${sender.id})`
    : 'Sender: unknown';

  return `You are an expense parser for a group expense tracking bot (like Splitwise).
Your job is to determine if a message is about an expense, and if so, extract structured data.

Group members:
${memberList}

${senderInfo}

Rules:
1. If the message looks like an expense entry (contains an amount/number and some description), set is_expense to true.
2. If it's just regular chat (greetings, questions, opinions with no monetary amount), set is_expense to false.
3. The amount should be a number. Extract it from the message.
4. Currency is THB by default unless explicitly stated otherwise.
5. If no payer is mentioned, assume the sender paid.
6. If "paid by" or similar phrase mentions a name/username, extract it.
7. If "split among" or "split between" or "only" mentions specific people, list them in split_among. Otherwise leave split_among empty (meaning split among all).
8. Extract a short description and a category (food, transport, accommodation, shopping, entertainment, drinks, other).

Message: "${text}"

Respond ONLY with valid JSON, no markdown, no explanation:
{
  "is_expense": boolean,
  "amount": number or null,
  "currency": "THB" or "INR",
  "description": "short description" or null,
  "category": "food|transport|accommodation|shopping|entertainment|drinks|other" or null,
  "paid_by_name": "member name" or null,
  "paid_by_username": "username without @" or null,
  "split_among": ["name1", "name2"] or []
}`;
}

export async function parseExpenseWithAI(apiKey, text, members, sender) {
  const prompt = buildPrompt(text, members, sender);

  const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    console.error('Gemini API error:', err);
    return null;
  }

  const data = await response.json();
  const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  console.log('[GEMINI] Raw response:', resultText?.slice(0, 500));
  if (!resultText) {
    console.error('[GEMINI] No text in response:', JSON.stringify(data).slice(0, 500));
    return null;
  }

  try {
    const cleaned = resultText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!parsed.is_expense || !parsed.amount || parsed.amount <= 0) {
      return { is_expense: false };
    }
    return parsed;
  } catch (err) {
    console.error('[GEMINI] JSON parse error:', err.message, 'Raw:', resultText);
    return null;
  }
}
