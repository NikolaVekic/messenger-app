# Messenger App

<img width="1192" height="833" alt="Screenshot 2026-06-16 160451" src="https://github.com/user-attachments/assets/9c2f9556-d0b6-42a7-b0a8-a57a3f910a72" />

A modern, end-to-end encrypted messenger built as a polished React experience. This is not just a chat UI mockup: it has real authentication, encrypted conversations, friend discovery, direct messages, group chats, presence, typing states, reactions, media, and a seeded demo world that makes the app feel alive the moment you open it.

## What We Built

Messenger App is a privacy-first chat application with the kind of details people expect from a real product:

- Personal accounts with Firebase Authentication
- Searchable friend profiles and accepted friendships
- One-on-one conversations and group chats
- End-to-end encrypted text messages
- Per-chat encryption keys wrapped for every member
- Recovery codes for restoring encrypted chats on another browser
- Message reactions, replies, edits, deletes, and read receipts
- Typing indicators and presence updates
- Image and GIF support
- Theme-aware, responsive UI for desktop and mobile
- Seeded demo accounts with realistic chat history

The goal was to make a messenger that feels immediate and human, not like an empty technical exercise. Open it, sign in, and there is already a small social world waiting: people making plans, swapping notes, sending photos, and chatting in groups.

## The Strengths

### Privacy Is Built Into The Conversation Model

Each user gets an RSA keypair. Each chat gets its own AES-GCM key. The chat key is wrapped separately for every member, so the database stores encrypted payloads instead of readable message text. The app decrypts in the browser after the user restores or generates their local private key.

That gives the project a real security architecture, while still keeping the user experience approachable through recovery codes.

### It Feels Like A Real Messenger

The product details matter here. Chats have unread states, sidebar previews, profile photos, group names, typing signals, replies, reactions, and friendly empty states. The UI is designed for daily use: compact, quick to scan, and responsive without feeling stripped down.

### Demo Data That Actually Shows The App

The seed script creates a full encrypted demo environment with multiple users, friendships, direct chats, and group chats. It also includes a newer demo account, Mira Lane, with six direct conversations and one group chat. One of Mira's conversations talks about her dachshund, Biscuit, and includes a real dog photo as a seeded chat image.

This makes the project easy to present: you do not have to explain what the app would look like once people use it. You can show it already in motion.

## Tech Stack

- React 18 for the application UI
- Vite for fast local development and production builds
- Tailwind CSS for the responsive interface
- Firebase Authentication for account login
- Firestore for users, friendships, chats, and settings
- Web Crypto API for RSA-OAEP and AES-GCM encryption
- Firebase Storage / media-ready message fields for attachments
- React Router for app navigation
- React Feather for clean interface icons

## Encryption Model

The app uses a browser-side encryption model:

1. A user signs in.
2. The app creates or restores that user's RSA-OAEP keypair.
3. A chat gets a unique AES-GCM key.
4. That AES key is wrapped with every member's public key.
5. Message text is encrypted with the chat key before being written to Firestore.
6. The browser unwraps the chat key with the local private key and decrypts messages for display.

Recovery codes are used to protect and restore a user's private key on another browser. If a user loses both the local private key and the recovery code, old encrypted messages stay unreadable, which is the point of the privacy model.

## Demo Account

After running the seed script, it prints fresh recovery codes for every seeded account.

The main presentation account is:

```text
Email: mira@example.com
Password: seedpass123
```

Use the recovery code printed beside Mira Lane after seeding. Recovery codes are regenerated every time the seed script runs.

## Run Locally

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## Seed Demo Data

The seed script creates users, friendships, encrypted direct messages, encrypted group chats, and recovery bundles.

```bash
node scripts/seed.js
```

When it finishes, copy the recovery code for the account you want to present with. For Mira, use the code printed beside `mira@example.com`.

## Project Shape

```text
src/
  components/      Chat UI, sidebar, modals, avatars, message bubbles
  context/         Auth, chat selection, toast, theme, user chats
  hooks/           Chat subscriptions, drafts, presence, recovery state
  lib/             Firebase, crypto, recovery, chat key helpers
  pages/           Login, home, friends, settings
  services/        Firestore and messaging operations
  styles/          Tailwind entry styles
scripts/
  seed.js          Encrypted demo data generator
public/
  profile/         Demo profile images
  chat/            Seeded chat media
```

## Why It Matters

This project shows more than "React plus Firebase." It shows how product polish, real-time data, and client-side encryption can work together in a small but complete messenger. The result is approachable enough to demo quickly, but deep enough to talk about architecture, trust, recovery, data modeling, and user experience.

It is a messenger that does the quiet things right: it protects the conversation, gives the interface a pulse, and gives the demo enough personality that people can immediately understand what was built.
