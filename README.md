# Messenger App

<img width="1411" height="870" alt="Screenshot 2026-06-18 130335" src="https://github.com/user-attachments/assets/4dd6bf70-0922-4666-b8f4-87129b1a9f9f" />

A modern, end-to-end encrypted messenger built as a polished React experience. This is not just a chat UI mockup: it has real authentication, encrypted conversations, friend discovery, direct messages, group chats, presence, typing states, reactions, media, and a seeded demo world that makes the app feel alive the moment you open it.

## What Was Built

This Messenger App is a privacy-first chat application with the kind of details people expect from a real product:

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
Recovery code: 5VI6-KU3I-YB2K-WVFS-SIL2-7EBG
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
