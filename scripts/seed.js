// Reseed script: wipes the chat / friendship graph for the seeded
// users, then creates fresh users + friendships + DMs + groups with
// full E2EE matching the app's encryption model.
//
// Usage:
//   node scripts/seed.js
//
// After it finishes:
//   1. Sign in via the app with `email + seedpass123`.
//   2. The KeyRecoveryBlocker will appear — paste the recovery code
//      printed for that user. The chats decrypt and become usable.

import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  Timestamp,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { v4 as uuid } from "uuid";

// Node 19+ exposes WebCrypto here; assign it globally so the same APIs
// we use in lib/crypto work in Node.
if (!globalThis.crypto) globalThis.crypto = webcrypto;

// ---------- env ----------
const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- crypto helpers (mirror lib/crypto + lib/recovery) ----------
const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = crypto.subtle;

function bufToBase64(buf) {
  return Buffer.from(buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf).toString("base64");
}
function base64ToBuf(b64) {
  return Buffer.from(b64, "base64").buffer.slice(0, Buffer.from(b64, "base64").byteLength);
}

async function genUserKeyPair() {
  const pair = await subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["wrapKey", "unwrapKey", "encrypt", "decrypt"],
  );
  const pubB64 = bufToBase64(await subtle.exportKey("spki", pair.publicKey));
  const privB64 = bufToBase64(await subtle.exportKey("pkcs8", pair.privateKey));
  return { pub: pair.publicKey, priv: pair.privateKey, pubB64, privB64 };
}

async function importPub(b64) {
  return subtle.importKey(
    "spki",
    Buffer.from(b64, "base64"),
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["encrypt", "wrapKey"],
  );
}

async function genChatKey() {
  return subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

async function wrapChatKey(chatKey, recipientPub) {
  const w = await subtle.wrapKey("raw", chatKey, recipientPub, { name: "RSA-OAEP" });
  return bufToBase64(w);
}

async function encryptText(plaintext, chatKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, chatKey, enc.encode(plaintext));
  return { ciphertext: bufToBase64(ct), iv: bufToBase64(iv.buffer) };
}

// --- recovery (PBKDF2-SHA256 / AES-GCM, matches src/lib/recovery.js) ---
const ITERATIONS = 250_000;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32[(value >> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function generateRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  return base32Encode(bytes).match(/.{1,4}/g).join("-");
}

function normalize(code) {
  return code.toUpperCase().replace(/[^A-Z2-7]/g, "");
}

async function pbkdf2(code, salt) {
  const baseKey = await subtle.importKey(
    "raw",
    enc.encode(normalize(code)),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function buildRecoveryBundle(privateKey, code) {
  const pkcs8 = await subtle.exportKey("pkcs8", privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aes = await pbkdf2(code, salt);
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, aes, pkcs8);
  return {
    algo: "PBKDF2-SHA256/AES-GCM",
    iterations: ITERATIONS,
    salt: bufToBase64(salt.buffer),
    iv: bufToBase64(iv.buffer),
    ciphertext: bufToBase64(ct),
  };
}

// ---------- seed plan ----------

const PASSWORD = "seedpass123";

const USERS = {
  alice:   { email: "alice@example.com",   displayName: "Alice Stone",   photoURL: "/profile/1.png" },
  bob:     { email: "bob@example.com",     displayName: "Bob Carter",    photoURL: "/profile/2.png" },
  charlie: { email: "charlie@example.com", displayName: "Charlie Park",  photoURL: "/profile/3.png" },
  diana:   { email: "diana@example.com",   displayName: "Diana Lee",     photoURL: "/profile/4.png" },
  emma:    { email: "emma@example.com",    displayName: "Emma Reeves",   photoURL: "/profile/5.png" },
  finn:    { email: "finn@example.com",    displayName: "Finn Wright",   photoURL: "/profile/6.png" },
  gwen:    { email: "gwen@example.com",    displayName: "Gwen Hayes",    photoURL: "/profile/7.png" },
  henry:   { email: "henry@example.com",   displayName: "Henry Moore",   photoURL: "/profile/8.png" },
  mira:    { email: "mira@example.com",    displayName: "Mira Lane",     photoURL: "/profile/9.png" },
};

const FRIENDSHIPS = [
  ["alice", "bob"], ["alice", "charlie"], ["alice", "diana"], ["alice", "emma"],
  ["mira", "alice"], ["mira", "bob"], ["mira", "charlie"], ["mira", "diana"], ["mira", "emma"], ["mira", "finn"],
  ["bob", "diana"], ["bob", "finn"], ["bob", "gwen"],
  ["charlie", "emma"], ["charlie", "henry"],
  ["diana", "gwen"], ["diana", "henry"],
  ["emma", "finn"], ["emma", "gwen"],
  ["finn", "henry"],
  ["gwen", "henry"],
];

// DM pairs + scripted exchange (alternating senders, first sender first)
const DMS = [
  {
    pair: ["mira", "alice"],
    msgs: [
      ["mira", "Hey Alice, I set up the notes for tomorrow's standup."],
      ["alice", "Amazing, thank you. Anything I should read first?"],
      ["mira", "Just the top section. I marked the open questions."],
      ["alice", "Got it. I'll add comments before lunch."],
    ],
  },
  {
    pair: ["mira", "bob"],
    msgs: [
      ["bob", "Lunch near the office today?"],
      ["mira", "Yes. I can do 12:30."],
      ["bob", "Perfect, noodle place?"],
      ["mira", "Sold. I have been craving it all week."],
    ],
  },
  {
    pair: ["mira", "charlie"],
    msgs: [
      ["charlie", "Can you look over the copy for the invite?"],
      ["mira", "Send it here and I'll punch it up."],
      ["charlie", "Dropping it in the doc now."],
      ["mira", "Nice, the opener already feels warmer."],
    ],
  },
  {
    pair: ["mira", "diana"],
    msgs: [
      ["diana", "Are you still joining yoga tonight?"],
      ["mira", "Yes, but I might be five minutes late."],
      ["diana", "No stress. I'll save you a spot."],
      ["mira", "You're the best."],
    ],
  },
  {
    pair: ["mira", "emma"],
    msgs: [
      ["emma", "How is Biscuit settling in?"],
      ["mira", "Honestly, like he owns the place already."],
      ["mira", { text: "Look at this face after a full ten minutes of refusing to walk.", imageUrl: "/chat/dachshund-4.jpg" }],
      ["emma", "That tiny serious stare is unbelievable."],
      ["mira", "He waits until strangers smile, then trots like it was his idea."],
      ["emma", "Please bring him to the park meetup. I need to meet this little legend."],
    ],
  },
  {
    pair: ["mira", "finn"],
    msgs: [
      ["finn", "Do you have the playlist from Saturday?"],
      ["mira", "Yep, sending it after work."],
      ["finn", "The last track has been stuck in my head."],
      ["mira", "Same. That's how you know it worked."],
    ],
  },
  {
    pair: ["alice", "bob"],
    msgs: [
      ["alice", "Hey Bob, want to catch up this weekend?"],
      ["bob", "Sounds good — Saturday afternoon?"],
      ["alice", "Perfect. Usual coffee place at 3?"],
      ["bob", "See you then 👋"],
    ],
  },
  {
    pair: ["alice", "charlie"],
    msgs: [
      ["charlie", "Can you send me the project brief when you get a sec?"],
      ["alice", "Yep, pulling it now."],
      ["alice", "Just sent it over email."],
      ["charlie", "Thanks — I'll review tonight."],
    ],
  },
  {
    pair: ["alice", "diana"],
    msgs: [
      ["diana", "Movie night Friday?"],
      ["alice", "I'm in. Your place?"],
      ["diana", "Yes! I'll handle snacks."],
    ],
  },
  {
    pair: ["bob", "diana"],
    msgs: [
      ["bob", "Did Alice tell you about the new gig?"],
      ["diana", "She did! Congrats on the lead."],
      ["bob", "Appreciate it. Let's grab dinner soon."],
    ],
  },
  {
    pair: ["bob", "finn"],
    msgs: [
      ["finn", "Gym Tuesday?"],
      ["bob", "6am as usual."],
      ["finn", "Bring the foam roller this time 😅"],
    ],
  },
  {
    pair: ["charlie", "emma"],
    msgs: [
      ["emma", "Found a great cafe downtown — coffee soon?"],
      ["charlie", "Always. Sat morning?"],
      ["emma", "Done."],
    ],
  },
  {
    pair: ["diana", "henry"],
    msgs: [
      ["henry", "Are you in for the run this Sunday?"],
      ["diana", "Yes. 8am start?"],
      ["henry", "7:30 — let's beat the heat."],
      ["diana", "Ugh okay, see you then."],
    ],
  },
  {
    pair: ["emma", "gwen"],
    msgs: [
      ["gwen", "Loved your photos from last week!"],
      ["emma", "Thanks 🙏 the light was perfect."],
      ["gwen", "Send me the raw files?"],
      ["emma", "Will do tonight."],
    ],
  },
  {
    pair: ["emma", "finn"],
    msgs: [
      ["finn", "What time is dinner this Friday?"],
      ["emma", "7pm — bring something to share."],
      ["finn", "Bringing the wine."],
    ],
  },
  {
    pair: ["gwen", "henry"],
    msgs: [
      ["gwen", "Did the package arrive?"],
      ["henry", "Yes — thank you 🙏"],
      ["gwen", "Anytime. Coffee soon?"],
    ],
  },
];

// Group chats + scripted exchange.
const GROUPS = [
  {
    name: "Mira's Weekend Plans",
    creator: "mira",
    members: ["mira", "alice", "diana", "finn"],
    msgs: [
      ["mira", "Weekend check: brunch first, then the market?"],
      ["alice", "Works for me. I can book the table."],
      ["diana", "I'll meet you at brunch. Market after sounds perfect."],
      ["finn", "I am in if someone reminds me where we parked last time."],
      ["mira", "Deal. I'll pin the location once Alice books it."],
    ],
  },
  {
    name: "Project Group",
    creator: "alice",
    members: ["alice", "bob", "charlie", "diana"],
    msgs: [
      ["alice", "Welcome everyone — kickoff doc is in shared folder."],
      ["bob", "Just opened it, looks great."],
      ["charlie", "I'll handle the research stream."],
      ["diana", "I can take design. Slack me when you have wireframes."],
      ["alice", "Thanks team. Sync Tuesday 10am 🚀"],
    ],
  },
  {
    name: "Weekend Crew",
    creator: "emma",
    members: ["emma", "finn", "gwen", "henry"],
    msgs: [
      ["emma", "Trail run Saturday — who's in?"],
      ["finn", "I'm there."],
      ["gwen", "Same, what time?"],
      ["henry", "Let's say 8am at the trailhead?"],
      ["emma", "Locked in 🏃‍♀️"],
    ],
  },
];

// ---------- runtime state ----------
let signedIn = null;
const profiles = {}; // key -> { uid, email, displayName, photoURL, pub, priv, pubB64, privB64, recoveryCode }
const friendshipDocs = new Set(); // ids we created — for clean-wipe pass

function directChatId(a, b) {
  return [a, b].sort().join("_");
}

async function asUser(key) {
  if (signedIn === key) return;
  if (signedIn) await signOut(auth);
  const profile = profiles[key];
  try {
    const cred = await signInWithEmailAndPassword(auth, profile.email, PASSWORD);
    if (!cred.user.displayName) {
      await updateProfile(cred.user, {
        displayName: profile.displayName,
        photoURL: profile.photoURL,
      });
    }
  } catch {
    const cred = await createUserWithEmailAndPassword(auth, profile.email, PASSWORD);
    await updateProfile(cred.user, {
      displayName: profile.displayName,
      photoURL: profile.photoURL,
    });
  }
  profile.uid = auth.currentUser.uid;
  signedIn = key;
}

// ---------- wipe phase ----------
async function wipeAsUser(key) {
  await asUser(key);
  const uid = profiles[key].uid;
  // chats: try to delete every chat where I'm a member.
  const chatSnap = await getDocs(
    query(collection(db, "chats"), where("members", "array-contains", uid)),
  );
  for (const d of chatSnap.docs) {
    try {
      await deleteDoc(d.ref);
    } catch {
      /* group I'm not creator of — skip; will be cleared by creator */
    }
  }
  // friendships: I'm a member → can delete.
  const fSnap = await getDocs(
    query(collection(db, "friendships"), where("members", "array-contains", uid)),
  );
  for (const d of fSnap.docs) {
    try { await deleteDoc(d.ref); } catch {}
  }
  // friendRequests: either side
  for (const field of ["from", "to"]) {
    const qSnap = await getDocs(
      query(collection(db, "friendRequests"), where(field, "==", uid)),
    );
    for (const d of qSnap.docs) {
      try { await deleteDoc(d.ref); } catch {}
    }
  }
  // blocks: blocker only
  const bSnap = await getDocs(
    query(collection(db, "blocks"), where("blocker", "==", uid)),
  );
  for (const d of bSnap.docs) {
    try { await deleteDoc(d.ref); } catch {}
  }
  // own private settings — clear recoveryBundle + chatPrefs
  try {
    await setDoc(
      doc(db, "userSettings", uid),
      { recoveryBundle: deleteField(), chatPrefs: deleteField() },
      { merge: true },
    );
  } catch {}
}

// ---------- key + profile setup ----------
async function setupUser(key) {
  await asUser(key);
  const profile = profiles[key];
  // Generate keypair + recovery bundle.
  const keys = await genUserKeyPair();
  const code = generateRecoveryCode();
  const bundle = await buildRecoveryBundle(keys.priv, code);

  profile.pub = keys.pub;
  profile.priv = keys.priv;
  profile.pubB64 = keys.pubB64;
  profile.privB64 = keys.privB64;
  profile.recoveryCode = code;

  await setDoc(
    doc(db, "users", profile.uid),
    {
      uid: profile.uid,
      displayName: profile.displayName,
      displayNameLower: profile.displayName.toLowerCase(),
      photoURL: profile.photoURL,
      publicKey: keys.pubB64,
    },
    { merge: false },
  );
  await setDoc(
    doc(db, "userSettings", profile.uid),
    {
      email: profile.email,
      recoveryBundle: bundle,
    },
    { merge: true },
  );
}

// ---------- friendships ----------
async function createFriendship(aKey, bKey) {
  await asUser(aKey);
  const a = profiles[aKey];
  const b = profiles[bKey];
  const id = directChatId(a.uid, b.uid);
  await setDoc(doc(db, "friendships", id), {
    members: [a.uid, b.uid].sort(),
    membersInfo: {
      [a.uid]: { displayName: a.displayName, photoURL: a.photoURL },
      [b.uid]: { displayName: b.displayName, photoURL: b.photoURL },
    },
    createdAt: serverTimestamp(),
  });
}

// ---------- chats ----------
async function buildChatKey(memberKeys) {
  const chatKey = await genChatKey();
  const wrappedKeys = {};
  for (const k of memberKeys) {
    wrappedKeys[profiles[k].uid] = await wrapChatKey(chatKey, profiles[k].pub);
  }
  return { chatKey, wrappedKeys };
}

async function appendMessage(chatId, senderKey, content, chatKey) {
  await asUser(senderKey);
  const body =
    typeof content === "string"
      ? { text: content }
      : { text: content?.text ?? "", imageUrl: content?.imageUrl };
  const payload = body.text ? await encryptText(body.text, chatKey) : null;
  const msg = {
    id: uuid(),
    senderId: profiles[senderKey].uid,
    senderName: profiles[senderKey].displayName,
    date: Timestamp.now(),
    ...(payload ? { ciphertext: payload.ciphertext, iv: payload.iv } : {}),
    ...(body.imageUrl ? { imageUrl: body.imageUrl } : {}),
  };
  const lastMessage = payload
    ? { ciphertext: payload.ciphertext, iv: payload.iv }
    : { text: "Photo" };
  await updateDoc(doc(db, "chats", chatId), {
    messages: arrayUnion(msg),
    lastMessage,
    updatedAt: serverTimestamp(),
  });
  // Small gap so timestamps separate visibly.
  await new Promise((r) => setTimeout(r, 80));
}

async function createDM({ pair, msgs }) {
  const [aKey, bKey] = pair;
  const a = profiles[aKey];
  const b = profiles[bKey];
  const id = directChatId(a.uid, b.uid);
  const { chatKey, wrappedKeys } = await buildChatKey([aKey, bKey]);

  await asUser(aKey);
  await setDoc(doc(db, "chats", id), {
    type: "dm",
    members: [a.uid, b.uid].sort(),
    memberInfo: {
      [a.uid]: { displayName: a.displayName, photoURL: a.photoURL },
      [b.uid]: { displayName: b.displayName, photoURL: b.photoURL },
    },
    wrappedKeys,
    messages: [],
    lastMessage: null,
    updatedAt: serverTimestamp(),
  });

  for (const [sender, text] of msgs) {
    await appendMessage(id, sender, text, chatKey);
  }
}

async function createGroup({ name, creator, members, msgs }) {
  const id = uuid();
  const memberUids = members.map((k) => profiles[k].uid);
  const memberInfo = {};
  for (const k of members) {
    const p = profiles[k];
    memberInfo[p.uid] = { displayName: p.displayName, photoURL: p.photoURL };
  }
  const { chatKey, wrappedKeys } = await buildChatKey(members);

  await asUser(creator);
  await setDoc(doc(db, "chats", id), {
    type: "group",
    name,
    photoURL: "",
    createdBy: profiles[creator].uid,
    members: memberUids,
    memberInfo,
    wrappedKeys,
    messages: [],
    lastMessage: null,
    updatedAt: serverTimestamp(),
  });

  for (const [sender, text] of msgs) {
    await appendMessage(id, sender, text, chatKey);
  }
}

// ---------- main ----------
async function main() {
  // Materialize profiles object.
  for (const [k, v] of Object.entries(USERS)) {
    profiles[k] = { ...v };
  }

  console.log("→ Auth provisioning (sign in / create for every user)…");
  for (const k of Object.keys(profiles)) {
    await asUser(k);
  }

  console.log("→ Wipe phase…");
  for (const k of Object.keys(profiles)) {
    await wipeAsUser(k);
  }

  console.log("→ Generating keypairs + recovery bundles…");
  for (const k of Object.keys(profiles)) {
    await setupUser(k);
  }

  console.log("→ Creating friendships…");
  for (const [a, b] of FRIENDSHIPS) {
    await createFriendship(a, b);
  }

  console.log("→ Creating DMs + messages…");
  for (const dm of DMS) {
    await createDM(dm);
  }

  console.log("→ Creating group chats + messages…");
  for (const g of GROUPS) {
    await createGroup(g);
  }

  await signOut(auth);

  // ---------- summary ----------
  console.log("\n=================================");
  console.log(" SEED COMPLETE");
  console.log("=================================");
  console.log(`\nPassword for all accounts: ${PASSWORD}\n`);
  console.log("Sign in normally, then paste the matching recovery code");
  console.log("when the 'Restore encryption' overlay asks for it.\n");
  console.log("─────────────────────────────────────────────────────────");
  for (const k of Object.keys(profiles)) {
    const p = profiles[k];
    console.log(
      ` ${p.displayName.padEnd(14)} ${p.email.padEnd(24)} ${p.recoveryCode}`,
    );
  }
  console.log("─────────────────────────────────────────────────────────");

  // Per-user breakdown for verification.
  console.log("\nFriendship & chat counts per user:");
  for (const k of Object.keys(profiles)) {
    const friends = FRIENDSHIPS.filter((p) => p.includes(k))
      .flat()
      .filter((x) => x !== k);
    const dmCount = DMS.filter((d) => d.pair.includes(k)).length;
    const groupCount = GROUPS.filter((g) => g.members.includes(k)).length;
    console.log(
      `  ${profiles[k].displayName.padEnd(14)} friends=${friends.length}  dms=${dmCount}  groups=${groupCount}`,
    );
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\nSeed failed:", err);
    process.exit(1);
  });
