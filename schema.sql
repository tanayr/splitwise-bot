-- Groups table (maps to Telegram group chats)
CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_chat_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  base_currency TEXT DEFAULT 'THB',
  created_at TEXT DEFAULT (datetime('now'))
);

-- Members table
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_user_id TEXT NOT NULL,
  telegram_chat_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  username TEXT,
  joined_at TEXT DEFAULT (datetime('now')),
  active INTEGER DEFAULT 1,
  UNIQUE(telegram_user_id, telegram_chat_id)
);

-- Expenses table
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_chat_id TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT,
  amount REAL NOT NULL,
  currency TEXT DEFAULT 'THB',
  paid_by_member_id INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  created_by_telegram_id TEXT NOT NULL,
  FOREIGN KEY (paid_by_member_id) REFERENCES members(id)
);

-- Splits table (who owes what portion of an expense)
CREATE TABLE IF NOT EXISTS splits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id)
);

-- Settlements table (when someone pays someone back)
CREATE TABLE IF NOT EXISTS settlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_chat_id TEXT NOT NULL,
  from_member_id INTEGER NOT NULL,
  to_member_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  currency TEXT DEFAULT 'THB',
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (from_member_id) REFERENCES members(id),
  FOREIGN KEY (to_member_id) REFERENCES members(id)
);
