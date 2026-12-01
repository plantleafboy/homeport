# Homeport (云阅 • YunRead)
### Minimalist AI-Powered Newsletter Aggregator & Reading Feed

Homeport is a local-first web application designed for private home servers and personal workstations. It aggregates subscription email newsletters from Gmail, Outlook, and custom IMAP sources into a unified, distraction-free reading feed.

---

## Features

- **Continuous Scrollable Feed**: Browse all your newsletters in one place without having to open and close emails.
- **Dual Display Modes**:
  - **Themed Mode**: Extracts clean article content using Mozilla Readability and wraps it in dynamic, harmonic AI-generated themes.
  - **Original Mode**: Renders the publisher's exact original layout inside a sandboxed `<iframe>` with scripts and tracking pixels stripped.
- **AI Theme Rerolling & Prompting**:
  - Click the **Reroll** button on any category stream (Technology, Finance, Climate, Culture, Science, Design) to generate new color palettes and typography.
  - Type a natural language prompt (e.g. *"Minimalist 1980s Financial Times with ivory paper"* or *"Dark cyber terminal with neon cyan"*) to instantly re-theme that category.
- **Auspicious Cloud (*Xiangyun* 祥云) Archival & 1-Year Retention**:
  - Unarchived newsletters are automatically cleared after **1 year (365 days)** to keep your server lightweight.
  - Clicking the **Chinese Cloud** icon on any article preserves it permanently, exempting it from the purge.
- **Instant Launch & Asynchronous Sync**:
  - Reads directly from local embedded SQLite in under 20ms.
  - Delta-sync checks your inboxes in the background on startup or via the manual **Refresh** button.
- **Attached Inbox Management**:
  - Connect Gmail, Outlook, or custom IMAP accounts with App Passwords in the **Settings** modal.

---

## Quick Start

### 1. Launch Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 2. Production Server (Home Server)
```bash
npm run build
npm start
```

---

## Managing Email Accounts (Settings)

1. Open **Homeport** in your browser.
2. Click the **Gear icon** (top right) to open Settings.
3. Select your provider preset (**Gmail**, **Outlook**, or **Custom IMAP**).
4. Enter your email address and **App Password**:
   - **Gmail**: Go to Google Account > Security > 2-Step Verification > App passwords.
   - **Outlook**: Go to Microsoft Account > Security > Advanced security options > App passwords.
5. Click **Save & Start Ingesting**. New subscription mail will be parsed, classified into topics, and displayed in your feed.
