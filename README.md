# Splitwise Telegram Bot

A Telegram bot that works like Splitwise for group expense tracking. Built on Cloudflare Workers + D1.

## Features

- **Natural language expense entry** — just type "food lunch 300" and the bot parses it via Gemini AI
- **Command-based entry** — use `/add` for explicit expense entry
- **Smart splitting** — default split among all members, or specify people
- **Balance tracking** — see who owes whom with `/balances`
- **Optimal settlements** — minimizes number of transactions to settle up
- **Currency support** — all expenses in THB with INR equivalents (1 THB = ₹2.92)
- **Auto-add members** — new group members are automatically tracked
- **Trip summary** — category and per-person breakdowns with `/summary`

## Setup Instructions

### 1. Create a Telegram Bot

1. Open Telegram and search for **@BotFather**
2. Send `/newbot`
3. Choose a name (e.g., "Thailand Trip Expenses")
4. Choose a username (e.g., `thai_splitwise_bot`)
5. Copy the **bot token** you receive

**Important bot settings** (send these to @BotFather):
- `/setprivacy` → Select your bot → **Disable** (so the bot can read all group messages for smart parsing)
- `/setjoingroups` → Select your bot → **Enable**

### 2. Set Up Cloudflare

```bash
# Login to Cloudflare (if not already)
wrangler login

# Navigate to project
cd /path/to/splitwise-bot

# Install dependencies
npm install

# Create the D1 database
wrangler d1 create splitwise-bot-db
```

After creating the database, copy the `database_id` from the output and update `wrangler.toml`:
```toml
[[d1_databases]]
binding = "DB"
database_name = "splitwise-bot-db"
database_id = "YOUR_DATABASE_ID_HERE"
```

### 3. Initialize the Database Schema

```bash
wrangler d1 execute splitwise-bot-db --remote --file=./schema.sql
```

### 4. Set Secrets

```bash
wrangler secret put TELEGRAM_BOT_TOKEN
# Paste your bot token when prompted

wrangler secret put GEMINI_API_KEY
# Paste your Gemini API key when prompted
```

### 5. Deploy

```bash
wrangler deploy
```

### 6. Register the Webhook

After deploying, visit this URL in your browser:
```
https://splitwise-bot.<your-subdomain>.workers.dev/setup-webhook
```

You should see `{"ok":true,"result":true,...}`

### 7. Add Bot to a Group

1. Create a Telegram group (or use an existing one)
2. Add your bot to the group
3. Each member who sends a message will be auto-registered
4. Start tracking expenses!

## Usage

### Natural Language (just type in the group)
- `food lunch 300` → ฿300 expense for food
- `taxi to hotel 150` → ฿150 transport expense
- `dinner 1200 paid by @john` → @john paid ฿1200
- `coffee 80 split @alice @bob` → split only between alice and bob

### Commands
| Command | Description |
|---------|-------------|
| `/help` | Show help message |
| `/balances` | Show who owes whom |
| `/settle @user 500` | Record a ฿500 payment to @user |
| `/history` | Show recent expenses |
| `/delete 5` | Delete expense #5 |
| `/members` | List group members |
| `/summary` | Trip summary with INR totals |

## Architecture

- **Runtime**: Cloudflare Workers (edge)
- **Database**: Cloudflare D1 (SQLite)
- **AI**: Google Gemini 2.5 Flash (natural language parsing)
- **Currency**: THB primary, INR conversion at 1 THB = ₹2.92
