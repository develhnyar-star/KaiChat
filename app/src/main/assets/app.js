// ===== KAICHAT APP.JS =====

const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605"
};

const CLOUD_NAME = "ll8ijq0e";
const UPLOAD_PRESET = "kaichat_profile_v2";

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();

// ===== GLOBAL STATE =====

let currentUser = null;
let activeChatId = null;
let stopMessages = null;
let stopChats = null;
let stopPublicMessages = null;
let stopOnlineCount = null;
let chatsCache = [];
let chatVersion = 0;
let presenceTimer = null;

// ===== HELPERS =====

function el(id) {
  return document.getElementById(id);
}

function makeAvatar(name, photoURL, size = 48) {
  const avatar = document.createElement("div");

  avatar.style.cssText =
    `width:${size}px;height:${size}px;border-radius:50%;` +
    "overflow:hidden;flex-shrink:0;background:#075bea;" +
    "color:white;display:flex;align-items:center;" +
    "justify-content:center;font-size:20px;";

  avatar.textContent = (name || "U").charAt(0).toUpperCase();

  if (photoURL) {
    const img = document.createElement("img");
    img.alt = "Profile picture";
    img.style.cssText = "width:100%;height:100%;object-fit:cover;";
    img.onload = () => avatar.replaceChildren(img);
    img.src = photoURL;
  }

  return avatar;
}

function formatMessageTime(timestamp) {
  if (!timestamp || !timestamp.toDate) return "Sending...";

  return timestamp.toDate().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
}

function formatMessageDate(timestamp) {
  if (!timestamp || !timestamp.toDate) return "";

  const date = timestamp.toDate();
  const today = new Date();
  const yesterday = new Date();

  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function makeDateSeparator(text) {
  const div = document.createElement("div");
  div.style.cssText = "text-align:center;margin:15px;color:#888;";
  div.textContent = text;
  return div;
}

// ===== NAVIGATION =====

function go(page) {
  if (page !== "chat") {
    if (stopMessages) stopMessages();
    stopMessages = null;
    activeChatId = null;
    chatVersion++;
  }

  document.querySelectorAll(".page").forEach(p => {
    p.classList.remove("active");
  });

  if (el(page)) el(page).classList.add("active");

  const header = el("appHeader");
  const nav = el("bottomNav");

  if (header) {
    header.style.display =
      currentUser && page !== "login" && page !== "signup"
        ? "flex" : "none";
  }

  if (nav) {
    nav.classList.toggle(
      "hidden",
      !currentUser || page === "login" || page === "signup"
    );
  }

  if (page === "users") loadUsers();
  if (page === "profile") showProfile();

  if (page === "chats" || page === "home") {
    renderChats();
  }

  if (page === "reels") loadReels();

  if (page === "publicChat") {
    loadPublicChat();
    startOnlineCount();
  } else {
    stopPublicChatListeners();
  }
}

// ===== LOGIN =====

async function kaiLogin() {
  const email = el("loginEmail").value.trim();
  const password = el("loginPassword").value;
  const status = el("authStatus");

  if (!email || !password) {
    status.textContent = "Email aur password likho.";
    return;
  }

  status.textContent = "Logging in...";

  try {
    await auth.signInWithEmailAndPassword(email, password);
    status.textContent = "";
  } catch (error) {
    status.textContent = "Error: " + error.message;
  }
}

// ===== SIGNUP =====

async function createAccount() {
  const name = el("signupName").value.trim();
  const email = el("signupEmail").value.trim();
  const password = el("signupPassword").value;

  if (!name || !email || !password) {
    alert("Sab fields fill karo.");
    return;
  }

  if (password.length < 6) {
    alert("Password minimum 6 characters ka ho.");
    return;
  }

  try {
    const result = await auth.createUserWithEmailAndPassword(
      email, password
    );

    await result.user.updateProfile({ displayName: name });

    await db.collection("users").doc(result.user.uid).set({
      name,
      bio: "",
      photoURL: "",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    go("home");
  } catch (error) {
    alert("Signup Error: " + error.message);
  }
}

// ===== RESET PASSWORD =====

async function resetPassword() {
  const email = el("loginEmail").value.trim();
  const status = el("authStatus");

  if (!email) {
    status.textContent = "Pehle email likho.";
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    status.textContent = "Reset email sent.";
  } catch (error) {
    status.textContent = "Error: " + error.message;
  }
}

// ===== LOGOUT =====

async function logout() {
  try {
    if (stopMessages) stopMessages();
    if (stopChats) stopChats();

    stopMessages = null;
    stopChats = null;

    stopPublicChatListeners();

    if (presenceTimer) {
      clearInterval(presenceTimer);
      presenceTimer = null;
    }

    await auth.signOut();
  } catch (error) {
    alert(error.message);
  }
}

// ===== PROFILE =====

async function showProfile() {
  const box = el("profileContent");
  if (!box || !currentUser) return;

  const uid = currentUser.uid;
  box.textContent = "Loading profile...";

  try {
    const doc = await db.collection("users").doc(uid).get();

    if (currentUser?.uid !== uid) return;

    const data = doc.exists ? doc.data() : {};
    box.innerHTML = "";

    const photo = document.createElement("img");
    photo.id = "profilePhotoPreview";
    photo.style.cssText =
      "width:110px;height:110px;border-radius:50%;object-fit:cover;";

    if (data.photoURL) {
      photo.src = data.photoURL;
    } else {
      photo.style.display = "none";
    }

    const name = document.createElement("input");
    name.id = "editProfileName";
    name.placeholder = "Your name";
    name.value = data.name || currentUser.displayName || "";

    const bio = document.createElement("textarea");
    bio.id = "editProfileBio";
    bio.placeholder = "Your bio";
    bio.value = data.bio || "";

    const file = document.createElement("input");
    file.id = "profilePhotoFile";
    file.type = "file";
    file.accept = "image/png,image/jpeg,image/webp";

    file.onchange = () => {
      const selected = file.files[0];
      if (!selected) return;

      const reader = new FileReader();

      reader.onload = event => {
        photo.src = event.target.result;
        photo.style.display = "inline-block";
        el("profileStatus").textContent =
          "Photo selected. Save Profile dabao.";
      };

      reader.readAsDataURL(selected);
    };

    const button = document.createElement("button");
    button.id = "saveProfileBtn";
    button.textContent = "Save Profile";
    button.onclick = saveProfile;

    const status = document.createElement("p");
    status.id = "profileStatus";

    box.append(photo, name, bio, file, button, status);

  } catch (error) {
    box.textContent = "Error: " + error.message;
  }
}

// ===== SAVE PROFILE =====

async function saveProfile() {
  if (!currentUser) return;

  const user = currentUser;
  const uid = user.uid;

  const name = el("editProfileName").value.trim();
  const bio = el("editProfileBio").value.trim();
  const file = el("profilePhotoFile").files[0];

  const status = el("profileStatus");
  const button = el("saveProfileBtn");

  if (!name) {
    status.textContent = "Name enter karo.";
    return;
  }

  button.disabled = true;
  status.textContent = "Saving...";

  try {
    const profile = { name, bio };

    if (file) {
      status.textContent = "Uploading photo...";

      const form = new FormData();
      form.append("file", file);
      form.append("upload_preset", UPLOAD_PRESET);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
        { method: "POST", body: form }
      );

      const result = await response.json();

      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || "Photo upload failed.");
      }

      profile.photoURL = result.secure_url;
    }

    if (currentUser?.uid !== uid) return;

    await db.collection("users").doc(uid).set({
      ...profile,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await user.updateProfile({ displayName: name });

    status.textContent = "Profile saved successfully.";

  } catch (error) {
    status.textContent = "Error: " + error.message;
  } finally {
    button.disabled = false;
  }
}

// ===== FIND PEOPLE - NEW USERS LIST =====

async function loadUsers() {
  const box = el("usersList");
  if (!box || !currentUser) return;

  const uid = currentUser.uid;
  box.textContent = "Loading users...";

  const followersBtn = document.createElement("button");
  followersBtn.textContent = "My Followers";
  followersBtn.onclick = () => showFollowList("followers");

  const followingBtn = document.createElement("button");
  followingBtn.textContent = "My Following";
  followingBtn.onclick = () => showFollowList("following");

  const peopleBox = document.createElement("div");

  box.replaceChildren(followersBtn, followingBtn, peopleBox);
  peopleBox.textContent = "Loading users...";

  try {
    const [users, following] = await Promise.all([
      db.collection("users").get(),
      db.collection("users").doc(uid)
        .collection("following").get()
    ]);

    if (currentUser?.uid !== uid || !peopleBox.isConnected) return;

    const followed = new Set(following.docs.map(doc => doc.id));

    const people = users.docs
      .filter(doc => doc.id !== uid)
      .map(doc => {
        const data = doc.data();

        return {
          uid: doc.id,
          name: data.name || "User",
          photoURL: data.photoURL || "",
          lastActive: data.lastActive?.toMillis?.() || 0
        };
      });

    const isOnline = person =>
      person.lastActive > Date.now() - 120000;

    function renderPeople() {
      if (!peopleBox.isConnected) return;

      peopleBox.replaceChildren();

      people.sort((a, b) =>
        Number(isOnline(b)) - Number(isOnline(a)) ||
        a.name.localeCompare(b.name)
      );

      if (!people.length) {
        peopleBox.textContent = "Abhi koi doosra user nahi hai.";
        return;
      }

      for (const person of people) {
        const row = document.createElement("div");

        row.style.cssText =
          "display:flex;align-items:center;gap:10px;" +
          "padding:12px;margin:10px 0;border:1px solid #ddd;" +
          "border-radius:14px;flex-wrap:wrap;";

        const avatar = makeAvatar(person.name, person.photoURL);

        const details = document.createElement("div");
        details.style.cssText = "flex:1;min-width:90px;";

        const name = document.createElement("strong");
        name.textContent = person.name;

        const status = document.createElement("div");
        status.style.cssText = "font-size:12px;margin-top:4px;";
        status.style.color = isOnline(person) ? "#16a34a" : "#888";
        status.textContent = isOnline(person)
          ? "🟢 Online" : "⚪ Offline";

        details.append(name, status);

        const followBtn = document.createElement("button");
        followBtn.textContent = followed.has(person.uid)
          ? "Following" : "Follow";

        followBtn.onclick = () => toggleFollow(person.uid, followBtn);

        const chatBtn = document.createElement("button");
        chatBtn.textContent = "Chat";
        chatBtn.onclick = () => startChat(person.uid, person.name);

        row.append(avatar, details, followBtn, chatBtn);
        peopleBox.appendChild(row);
      }
    }

    renderPeople();

  } catch (error) {
    peopleBox.textContent = "Error: " + error.message;
  }
}

// ===== FOLLOW / UNFOLLOW =====

async function toggleFollow(otherUid, button) {
  if (!currentUser || otherUid === currentUser.uid) return;

  const uid = currentUser.uid;
  button.disabled = true;

  const followingRef = db.collection("users")
    .doc(uid).collection("following").doc(otherUid);

  const followerRef = db.collection("users")
    .doc(otherUid).collection("followers").doc(uid);

  try {
    const existing = await followingRef.get();
    const batch = db.batch();

    if (existing.exists) {
      batch.delete(followingRef);
      batch.delete(followerRef);
      await batch.commit();
      button.textContent = "Follow";
    } else {
      const timestamp =
        firebase.firestore.FieldValue.serverTimestamp();

      batch.set(followingRef, {
        uid: otherUid,
        createdAt: timestamp
      });

      batch.set(followerRef, {
        uid,
        createdAt: timestamp
      });

      await batch.commit();
      button.textContent = "Following";
    }

  } catch (error) {
    alert("Follow Error: " + error.message);
  } finally {
    button.disabled = false;
  }
}

// ===== FOLLOWERS / FOLLOWING LIST =====

async function showFollowList(type) {
  if (!currentUser) return;
  if (type !== "followers" && type !== "following") return;

  const box = el("usersList");
  if (!box) return;

  const uid = currentUser.uid;
  box.textContent = "Loading " + type + "...";

  try {
    const snapshot = await db.collection("users")
      .doc(uid).collection(type).get();

    if (currentUser?.uid !== uid) return;

    box.innerHTML = "";

    const back = document.createElement("button");
    back.textContent = "← Back to People";
    back.onclick = loadUsers;

    const heading = document.createElement("h3");
    heading.textContent =
      type === "followers" ? "My Followers" : "My Following";

    box.append(back, heading);

    if (snapshot.empty) {
      const empty = document.createElement("p");
      empty.textContent = type === "followers"
        ? "Abhi koi follower nahi hai."
        : "Abhi aap kisi ko follow nahi kar rahe.";

      box.appendChild(empty);
      return;
    }

    for (const item of snapshot.docs) {
      const personUid = item.id;

      const userDoc = await db.collection("users")
        .doc(personUid).get();

      if (currentUser?.uid !== uid) return;
      if (!userDoc.exists) continue;

      const data = userDoc.data();
      const name = data.name || "User";

      const row = document.createElement("div");
      row.style.cssText =
        "display:flex;align-items:center;gap:10px;" +
        "padding:10px;margin:8px 0;border:1px solid #ddd;" +
        "border-radius:10px;";

      const avatar = makeAvatar(name, data.photoURL);

      const label = document.createElement("span");
      label.textContent = name;
      label.style.flex = "1";

      const chatBtn = document.createElement("button");
      chatBtn.textContent = "Chat";
      chatBtn.onclick = () => startChat(personUid, name);

      row.append(avatar, label, chatBtn);
      box.appendChild(row);
    }

  } catch (error) {
    box.textContent = "Error: " + error.message;
  }
}

// ===== START CHAT =====

async function startChat(otherUid, otherName) {
  if (!currentUser || otherUid === currentUser.uid) return;

  const uid = currentUser.uid;
  const participants = [uid, otherUid].sort();
  const chatId = participants.join("_");

  try {
    await db.collection("chats").doc(chatId).set({
      participants
    }, { merge: true });

    if (currentUser?.uid !== uid) return;

    openChat(chatId, otherName);

  } catch (error) {
    alert("Chat Error: " + error.message);
  }
}

// ===== OPEN PRIVATE CHAT =====

async function openChat(chatId, name) {
  if (!currentUser) return;

  if (stopMessages) stopMessages();
  stopMessages = null;

  const uid = currentUser.uid;
  const version = ++chatVersion;

  activeChatId = chatId;

  el("chatName").textContent = name || "Chat";
  el("chatPresence").textContent = "";
  el("messageInput").value = "";
  el("messages").textContent = "Loading messages...";

  go("chat");

  const profiles = {};

  try {
    const chatDoc = await db.collection("chats").doc(chatId).get();
    const participants = chatDoc.data()?.participants || [];

    await Promise.all(participants.map(async id => {
      const doc = await db.collection("users").doc(id).get();
      if (doc.exists) profiles[id] = doc.data();
    }));

  } catch (error) {
    console.log("Profile loading:", error.message);
  }

  if (
    activeChatId !== chatId ||
    currentUser?.uid !== uid ||
    version !== chatVersion
  ) return;

  const otherId = Object.keys(profiles).find(id => id !== uid);
  const otherProfile = otherId ? profiles[otherId] : {};

  const headerAvatar = el("chatHeaderAvatar");

  if (headerAvatar) {
    headerAvatar.replaceChildren(
      makeAvatar(otherProfile.name || name, otherProfile.photoURL, 48)
    );
  }

  if (otherProfile.name) {
    el("chatName").textContent = otherProfile.name;
  }

  stopMessages = db.collection("chats")
    .doc(chatId).collection("messages")
    .orderBy("createdAt", "asc")
    .onSnapshot({ includeMetadataChanges: true }, snapshot => {

      if (
        activeChatId !== chatId ||
        currentUser?.uid !== uid ||
        version !== chatVersion
      ) return;

      const box = el("messages");
      box.innerHTML = "";

      let lastDate = "";

      snapshot.forEach(doc => {
        const data = doc.data();
        const mine = data.senderId === uid;

        if (
          !mine &&
          !document.hidden &&
          !doc.metadata.hasPendingWrites &&
          !(data.seenBy || []).includes(uid)
        ) {
          doc.ref.update({
            seenBy: firebase.firestore.FieldValue.arrayUnion(uid)
          }).catch(error => console.log("Seen Error:", error.message));
        }

        const dateText = formatMessageDate(data.createdAt);

        if (dateText && dateText !== lastDate) {
          box.appendChild(makeDateSeparator(dateText));
          lastDate = dateText;
        }

        const profile = profiles[data.senderId] || {};
        const senderName = mine ? "You" : (profile.name || name || "User");

        const row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:flex-end;gap:8px;margin:10px 4px;";
        row.style.flexDirection = mine ? "row-reverse" : "row";

        const avatar = makeAvatar(senderName, profile.photoURL || "", 36);

        const bubble = document.createElement("div");
        bubble.style.cssText =
          "padding:10px 14px;border-radius:14px;color:white;" +
          "overflow-wrap:anywhere;max-width:75%;white-space:pre-wrap;";
        bubble.style.background = mine ? "#075bea" : "#555";

        const label = document.createElement("div");
        label.style.cssText =
          "font-size:12px;opacity:.85;margin-bottom:4px;font-weight:bold;";
        label.textContent = senderName;

        const content = document.createElement("div");
        content.textContent = data.text || "";

        const time = document.createElement("div");
        time.style.cssText =
          "font-size:11px;opacity:.75;text-align:right;margin-top:4px;";
        time.textContent = formatMessageTime(data.createdAt);

        bubble.append(label, content, time);

        if (mine) {
          const status = document.createElement("div");
          const seen = (data.seenBy || []).some(id => id !== uid);

          status.style.cssText =
            "font-size:11px;text-align:right;margin-top:3px;";
          status.style.color = seen ? "#a5f3fc" : "#fff";
          status.textContent = seen
            ? "✓✓ Seen"
            : doc.metadata.hasPendingWrites ? "Sending..." : "✓ Sent";

          bubble.appendChild(status);
        }

        row.append(avatar, bubble);
        box.appendChild(row);
      });

      if (snapshot.empty) {
        box.textContent = "Abhi koi message nahi hai.";
      }

      box.scrollTop = box.scrollHeight;

    }, error => {
      if (activeChatId === chatId) {
        el("messages").textContent = "Error: " + error.message;
      }
    });
}

// ===== SEND PRIVATE MESSAGE =====

async function sendMessage() {
  if (!currentUser || !activeChatId) return;

  const input = el("messageInput");
  const message = input.value.trim();
  const chatId = activeChatId;
  const uid = currentUser.uid;

  if (!message) return;

  if (message.length > 1000) {
    alert("Message 1000 characters se chhota hona chahiye.");
    return;
  }

  input.value = "";

  try {
    await db.collection("chats").doc(chatId)
      .collection("messages").add({
        text: message,
        senderId: uid,
        seenBy: [],
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

  } catch (error) {
    input.value = message;
    alert("Send failed: " + error.message);
  }
}

// ===== PUBLIC CHAT =====

function stopPublicChatListeners() {
  if (stopPublicMessages) {
    stopPublicMessages();
    stopPublicMessages = null;
  }

  if (stopOnlineCount) {
    stopOnlineCount();
    stopOnlineCount = null;
  }
}

function loadPublicChat() {
  if (!currentUser) return;

  const box = el("publicMessages");
  if (!box) return;

  if (stopPublicMessages) {
    stopPublicMessages();
    stopPublicMessages = null;
  }

  box.textContent = "Loading Public Chat...";

  stopPublicMessages = db.collection("publicMessages")
    .orderBy("createdAt", "asc")
    .limitToLast(100)
    .onSnapshot(snapshot => {

      if (!currentUser || !el("publicChat")?.classList.contains("active")) {
        return;
      }

      box.innerHTML = "";

      let lastDate = "";

      snapshot.forEach(doc => {
        const data = doc.data();

        const dateText = formatMessageDate(data.createdAt);

        if (dateText && dateText !== lastDate) {
          box.appendChild(makeDateSeparator(dateText));
          lastDate = dateText;
        }

        const mine = data.uid === currentUser.uid;

        const row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:flex-end;gap:8px;margin:12px 4px;";
        row.style.flexDirection = mine ? "row-reverse" : "row";

        const avatar = makeAvatar(
          data.name || "User",
          data.photoURL || "",
          36
        );

        const bubble = document.createElement("div");
        bubble.style.cssText =
          "padding:10px 14px;border-radius:14px;color:white;" +
          "overflow-wrap:anywhere;max-width:78%;white-space:pre-wrap;";
        bubble.style.background = mine ? "#075bea" : "#555";

        const sender = document.createElement("div");
        sender.style.cssText =
          "font-size:12px;font-weight:bold;margin-bottom:5px;";
        sender.textContent = mine ? "You" : (data.name || "User");

        const message = document.createElement("div");
        message.textContent = data.text || "";

        const time = document.createElement("div");
        time.style.cssText =
          "font-size:11px;opacity:.8;text-align:right;margin-top:5px;";
        time.textContent = formatMessageTime(data.createdAt);

        bubble.append(sender, message, time);
        row.append(avatar, bubble);
        box.appendChild(row);
      });

      if (snapshot.empty) {
        box.textContent =
          "Public Chat mein abhi koi message nahi. Pehla message bhejein!";
      }

      box.scrollTop = box.scrollHeight;

    }, error => {
      box.textContent = "Public Chat Error: " + error.message;
      console.log("Public Chat:", error.message);
    });
}

// ===== SEND PUBLIC MESSAGE =====

async function sendPublicMessage() {
  if (!currentUser) {
    alert("Pehle login karein.");
    return;
  }

  const input = el("publicMessageInput");
  if (!input) return;

  const message = input.value.trim();

  if (!message) return;

  if (message.length > 1000) {
    alert("Message 1000 characters se chhota hona chahiye.");
    return;
  }

  const uid = currentUser.uid;
  const user = currentUser;

  input.disabled = true;

  try {
    const userDoc = await db.collection("users").doc(uid).get();

    if (currentUser?.uid !== uid) return;

    const profile = userDoc.exists ? userDoc.data() : {};

    await db.collection("publicMessages").add({
      text: message,
      uid,
      name: profile.name || user.displayName || "User",
      photoURL: profile.photoURL || "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    input.value = "";

  } catch (error) {
    alert("Public Message Error: " + error.message);
  } finally {
    input.disabled = false;
  }
}

// ===== ONLINE USERS / PRESENCE =====

async function updateMyPresence() {
  if (!currentUser) return;

  const uid = currentUser.uid;

  try {
    await db.collection("users").doc(uid).set({
      lastActive: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

  } catch (error) {
    console.log("Presence Error:", error.message);
  }
}

function startOnlineCount() {
  if (!currentUser) return;

  const countBox = el("publicOnlineCount");
  if (!countBox) return;

  if (stopOnlineCount) {
    stopOnlineCount();
    stopOnlineCount = null;
  }

  const cutoff = new Date(Date.now() - 120000);

  stopOnlineCount = db.collection("users")
    .where("lastActive", ">", firebase.firestore.Timestamp.fromDate(cutoff))
    .onSnapshot(snapshot => {
      if (!currentUser) return;

      countBox.textContent = snapshot.size + " Online";
    }, error => {
      countBox.textContent = "Online count unavailable";
      console.log("Online count error:", error.message);
    });
}

// ===== AUTH STATE =====

auth.onAuthStateChanged(async user => {
  currentUser = user;

  if (user) {
    const userRef = db.collection("users").doc(user.uid);

    try {
      const userDoc = await userRef.get();

      if (currentUser?.uid !== user.uid) return;

      if (!userDoc.exists) {
        await userRef.set({
          name: user.displayName || "User",
          bio: "",
          photoURL: "",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      }

      await updateMyPresence();

      if (presenceTimer) clearInterval(presenceTimer);

      presenceTimer = setInterval(() => {
        updateMyPresence();
      }, 60000);

      go("home");

      if (stopChats) stopChats();

      stopChats = db.collection("chats")
        .where("participants", "array-contains", user.uid)
        .onSnapshot(() => {
          if (currentUser?.uid === user.uid) {
            renderChats();
          }
        }, error => {
          console.log("Chat listener:", error.message);
        });

      renderChats();

    } catch (error) {
      console.log("Login setup error:", error.message);

      const status = el("authStatus");
      if (status) {
        status.textContent = "Account setup error: " + error.message;
      }
    }

  } else {
    if (stopMessages) stopMessages();
    if (stopChats) stopChats();

    stopMessages = null;
    stopChats = null;
    activeChatId = null;

    stopPublicChatListeners();

    if (presenceTimer) {
      clearInterval(presenceTimer);
      presenceTimer = null;
    }

    go("login");
  }
});

// ===== PRIVATE CHAT LIST =====

async function renderChats() {
  const box = el("chatList");
  const recent = el("recentChats");

  if (!currentUser) return;

  const uid = currentUser.uid;

  try {
    const snapshot = await db.collection("chats")
      .where("participants", "array-contains", uid)
      .get();

    if (currentUser?.uid !== uid) return;

    chatsCache = [];

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const otherUid = (data.participants || []).find(id => id !== uid);

      if (!otherUid) continue;

      const userDoc = await db.collection("users").doc(otherUid).get();
      const profile = userDoc.exists ? userDoc.data() : {};

      const messages = await doc.ref.collection("messages")
        .orderBy("createdAt", "desc")
        .limit(1)
        .get();

      const lastMessage = messages.empty
        ? null : messages.docs[0].data();

      chatsCache.push({
        id: doc.id,
        otherUid,
        name: profile.name || "User",
        photoURL: profile.photoURL || "",
        lastMessage: lastMessage?.text || "Start chatting"
      });
    }

    if (currentUser?.uid !== uid) return;

    const renderInto = target => {
      if (!target) return;

      target.innerHTML = "";

      if (!chatsCache.length) {
        target.textContent = "Abhi koi chat nahi hai.";
        return;
      }

      chatsCache.forEach(chat => {
        const row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:center;gap:10px;" +
          "padding:12px;border-bottom:1px solid #ddd;";

        const avatar = makeAvatar(chat.name, chat.photoURL);

        const details = document.createElement("div");
        details.style.flex = "1";

        const name = document.createElement("strong");
        name.textContent = chat.name;

        const last = document.createElement("p");
        last.style.cssText = "margin:4px 0;color:#777;";
        last.textContent = chat.lastMessage;

        details.append(name, last);

        const button = document.createElement("button");
        button.textContent = "Open Chat";
        button.onclick = () => openChat(chat.id, chat.name);

        row.append(avatar, details, button);
        target.appendChild(row);
      });
    };

    renderInto(box);
    renderInto(recent);

  } catch (error) {
    if (box) box.textContent = "Error: " + error.message;
    console.log("Render chats:", error.message);
  }
}

// ===== REELS =====

async function loadReels() {
  const box = el("reelsFeed");
  if (!box || !currentUser) return;

  box.textContent = "Loading reels...";

  try {
    const snapshot = await db.collection("reels")
      .orderBy("createdAt", "desc")
      .limit(30)
      .get();

    box.innerHTML = "";

    if (snapshot.empty) {
      box.textContent = "Abhi koi reel nahi hai.";
      return;
    }

    snapshot.forEach(doc => {
      const data = doc.data();

      const item = document.createElement("div");
      item.style.cssText =
        "margin:12px 0;padding:10px;border:1px solid #ddd;" +
        "border-radius:12px;";

      const video = document.createElement("video");
      video.src = data.videoURL;
      video.controls = true;
      video.playsInline = true;
      video.style.cssText =
        "width:100%;max-height:450px;border-radius:10px;";

      const caption = document.createElement("p");
      caption.textContent = data.caption || "";

      item.append(video, caption);
      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = "Reels Error: " + error.message;
  }
}

async function uploadReel() {
  if (!currentUser) return;

  const fileInput = el("reelFile");
  const captionInput = el("reelCaption");
  const status = el("reelStatus");

  const file = fileInput?.files?.[0];

  if (!file) {
    status.textContent = "Video select karo.";
    return;
  }

  if (!file.type.startsWith("video/")) {
    status.textContent = "Video file select karo.";
    return;
  }

  status.textContent = "Uploading video...";

  try {
    const form = new FormData();
    form.append("file", file);
    form.append("upload_preset", UPLOAD_PRESET);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`,
      { method: "POST", body: form }
    );

    const result = await response.json();

    if (!response.ok || !result.secure_url) {
      throw new Error(result.error?.message || "Video upload failed.");
    }

    await db.collection("reels").add({
      uid: currentUser.uid,
      videoURL: result.secure_url,
      caption: captionInput?.value.trim() || "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    status.textContent = "Reel uploaded successfully.";
    fileInput.value = "";

    if (captionInput) captionInput.value = "";

    loadReels();

  } catch (error) {
    status.textContent = "Upload Error: " + error.message;
  }
}

// ===== GLOBAL FUNCTIONS =====

window.kaiLogin = kaiLogin;
window.createAccount = createAccount;
window.resetPassword = resetPassword;
window.logout = logout;
window.go = go;
window.sendMessage = sendMessage;
window.openChat = openChat;
window.startChat = startChat;
window.saveProfile = saveProfile;
window.uploadReel = uploadReel;
window.loadUsers = loadUsers;
window.showFollowList = showFollowList;
window.toggleFollow = toggleFollow;
window.showProfile = showProfile;
window.renderChats = renderChats;
window.loadReels = loadReels;
window.loadPublicChat = loadPublicChat;
window.sendPublicMessage = sendPublicMessage;
window.updateMyPresence = updateMyPresence;
window.startOnlineCount = startOnlineCount;

      const data = doc.data();
      const otherUid = doc.id;
      const name = data.name || "User";

      count++;

      const row = document.createElement("div");
      row.style.cssText =
        "display:flex;align-items:center;gap:8px;padding:10px;" +
        "border:1px solid #ddd;border-radius:10px;margin-bottom:10px;";

      const avatar = makeAvatar(name, data.photoURL);

      const label = document.createElement("span");
      label.textContent = name;
      label.style.flex = "1";

      const followBtn = document.createElement("button");
      followBtn.textContent = "Loading...";
      followBtn.disabled = true;

      const chatBtn = document.createElement("button");
      chatBtn.textContent = "Chat";
      chatBtn.onclick = () => startChat(otherUid, name);

      row.append(avatar, label, followBtn, chatBtn);
      peopleBox.appendChild(row);

      try {
        const followingDoc = await db.collection("users")
          .doc(uid).collection("following").doc(otherUid).get();

        if (currentUser?.uid !== uid) return;

        followBtn.disabled = false;
        followBtn.textContent = followingDoc.exists
          ? "Following" : "Follow";

        followBtn.onclick = () => toggleFollow(otherUid, followBtn);

      } catch (error) {
        followBtn.textContent = "Error";
        console.log("Follow status:", error.message);
      }
    }

    if (!count) {
      peopleBox.textContent = "Abhi koi doosra user nahi hai.";
    }

  } catch (error) {
    peopleBox.textContent = "Error: " + error.message;
  }
}

// ===== FOLLOW / UNFOLLOW =====

async function toggleFollow(otherUid, button) {
  if (!currentUser || otherUid === currentUser.uid) return;

  const uid = currentUser.uid;
  button.disabled = true;

  const followingRef = db.collection("users")
    .doc(uid).collection("following").doc(otherUid);

  const followerRef = db.collection("users")
    .doc(otherUid).collection("followers").doc(uid);

  try {
    const existing = await followingRef.get();
    const batch = db.batch();

    if (existing.exists) {
      batch.delete(followingRef);
      batch.delete(followerRef);
      await batch.commit();
      button.textContent = "Follow";
    } else {
      const timestamp =
        firebase.firestore.FieldValue.serverTimestamp();

      batch.set(followingRef, {
        uid: otherUid,
        createdAt: timestamp
      });

      batch.set(followerRef, {
        uid,
        createdAt: timestamp
      });

      await batch.commit();
      button.textContent = "Following";
    }

  } catch (error) {
    alert("Follow Error: " + error.message);
  } finally {
    button.disabled = false;
  }
}

// ===== FOLLOWERS / FOLLOWING LIST =====

async function showFollowList(type) {
  if (!currentUser) return;
  if (type !== "followers" && type !== "following") return;

  const box = el("usersList");
  if (!box) return;

  const uid = currentUser.uid;
  box.textContent = "Loading " + type + "...";

  try {
    const snapshot = await db.collection("users")
      .doc(uid).collection(type).get();

    if (currentUser?.uid !== uid) return;

    box.innerHTML = "";

    const back = document.createElement("button");
    back.textContent = "← Back to People";
    back.onclick = loadUsers;

    const heading = document.createElement("h3");
    heading.textContent =
      type === "followers" ? "My Followers" : "My Following";

    box.append(back, heading);

    if (snapshot.empty) {
      const empty = document.createElement("p");
      empty.textContent = type === "followers"
        ? "Abhi koi follower nahi hai."
        : "Abhi aap kisi ko follow nahi kar rahe.";
      box.appendChild(empty);
      return;
    }

    for (const item of snapshot.docs) {
      const personUid = item.id;

      const userDoc = await db.collection("users")
        .doc(personUid).get();

      if (currentUser?.uid !== uid) return;
      if (!userDoc.exists) continue;

      const data = userDoc.data();
      const name = data.name || "User";

      const row = document.createElement("div");
      row.style.cssText =
        "display:flex;align-items:center;gap:10px;" +
        "padding:10px;margin:8px 0;border:1px solid #ddd;" +
        "border-radius:10px;";

      const avatar = makeAvatar(name, data.photoURL);

      const label = document.createElement("span");
      label.textContent = name;
      label.style.flex = "1";

      const chatBtn = document.createElement("button");
      chatBtn.textContent = "Chat";
      chatBtn.onclick = () => startChat(personUid, name);

      row.append(avatar, label, chatBtn);
      box.appendChild(row);
    }

  } catch (error) {
    box.textContent = "Error: " + error.message;
  }
}

// ===== START CHAT =====

async function startChat(otherUid, otherName) {
  if (!currentUser || otherUid === currentUser.uid) return;

  const uid = currentUser.uid;
  const participants = [uid, otherUid].sort();
  const chatId = participants.join("_");

  try {
    await db.collection("chats").doc(chatId).set({
      participants
    }, { merge: true });

    if (currentUser?.uid !== uid) return;

    openChat(chatId, otherName);

  } catch (error) {
    alert("Chat Error: " + error.message);
  }
}

// ===== OPEN PRIVATE CHAT =====

async function openChat(chatId, name) {
  if (!currentUser) return;

  if (stopMessages) stopMessages();
  stopMessages = null;

  const uid = currentUser.uid;
  const version = ++chatVersion;

  activeChatId = chatId;

  el("chatName").textContent = name || "Chat";
  el("chatPresence").textContent = "";
  el("messageInput").value = "";
  el("messages").textContent = "Loading messages...";

  go("chat");

  const profiles = {};

  try {
    const chatDoc = await db.collection("chats").doc(chatId).get();
    const participants = chatDoc.data()?.participants || [];

    await Promise.all(participants.map(async id => {
      const doc = await db.collection("users").doc(id).get();
      if (doc.exists) profiles[id] = doc.data();
    }));

  } catch (error) {
    console.log("Profile loading:", error.message);
  }

  if (
    activeChatId !== chatId ||
    currentUser?.uid !== uid ||
    version !== chatVersion
  ) return;

  const otherId = Object.keys(profiles).find(id => id !== uid);
  const otherProfile = otherId ? profiles[otherId] : {};

  const headerAvatar = el("chatHeaderAvatar");

  if (headerAvatar) {
    headerAvatar.replaceChildren(
      makeAvatar(otherProfile.name || name, otherProfile.photoURL, 48)
    );
  }

  if (otherProfile.name) {
    el("chatName").textContent = otherProfile.name;
  }

  stopMessages = db.collection("chats")
    .doc(chatId).collection("messages")
    .orderBy("createdAt", "asc")
    .onSnapshot({ includeMetadataChanges: true }, snapshot => {

      if (
        activeChatId !== chatId ||
        currentUser?.uid !== uid ||
        version !== chatVersion
      ) return;

      const box = el("messages");
      box.innerHTML = "";

      let lastDate = "";

      snapshot.forEach(doc => {
        const data = doc.data();
        const mine = data.senderId === uid;

        if (
          !mine &&
          !document.hidden &&
          !doc.metadata.hasPendingWrites &&
          !(data.seenBy || []).includes(uid)
        ) {
          doc.ref.update({
            seenBy: firebase.firestore.FieldValue.arrayUnion(uid)
          }).catch(error => console.log("Seen Error:", error.message));
        }

        const dateText = formatMessageDate(data.createdAt);

        if (dateText && dateText !== lastDate) {
          box.appendChild(makeDateSeparator(dateText));
          lastDate = dateText;
        }

        const profile = profiles[data.senderId] || {};
        const senderName = mine ? "You" : (profile.name || name || "User");

        const row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:flex-end;gap:8px;margin:10px 4px;";
        row.style.flexDirection = mine ? "row-reverse" : "row";

        const avatar = makeAvatar(senderName, profile.photoURL || "", 36);

        const bubble = document.createElement("div");
        bubble.style.cssText =
          "padding:10px 14px;border-radius:14px;color:white;" +
          "overflow-wrap:anywhere;max-width:75%;white-space:pre-wrap;";
        bubble.style.background = mine ? "#075bea" : "#555";

        const label = document.createElement("div");
        label.style.cssText =
          "font-size:12px;opacity:.85;margin-bottom:4px;font-weight:bold;";
        label.textContent = senderName;

        const content = document.createElement("div");
        content.textContent = data.text || "";

        const time = document.createElement("div");
        time.style.cssText =
          "font-size:11px;opacity:.75;text-align:right;margin-top:4px;";
        time.textContent = formatMessageTime(data.createdAt);

        bubble.append(label, content, time);

        if (mine) {
          const status = document.createElement("div");
          const seen = (data.seenBy || []).some(id => id !== uid);

          status.style.cssText =
            "font-size:11px;text-align:right;margin-top:3px;";
          status.style.color = seen ? "#a5f3fc" : "#fff";
          status.textContent = seen
            ? "✓✓ Seen"
            : doc.metadata.hasPendingWrites ? "Sending..." : "✓ Sent";

          bubble.appendChild(status);
        }

        row.append(avatar, bubble);
        box.appendChild(row);
      });

      if (snapshot.empty) {
        box.textContent = "Abhi koi message nahi hai.";
      }

      box.scrollTop = box.scrollHeight;

    }, error => {
      if (activeChatId === chatId) {
        el("messages").textContent = "Error: " + error.message;
      }
    });
}

// ===== SEND PRIVATE MESSAGE =====

async function sendMessage() {
  if (!currentUser || !activeChatId) return;

  const input = el("messageInput");
  const message = input.value.trim();
  const chatId = activeChatId;
  const uid = currentUser.uid;

  if (!message) return;

  if (message.length > 1000) {
    alert("Message 1000 characters se chhota hona chahiye.");
    return;
  }

  input.value = "";

  try {
    await db.collection("chats").doc(chatId)
      .collection("messages").add({
        text: message,
        senderId: uid,
        seenBy: [],
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

  } catch (error) {
    input.value = message;
    alert("Send failed: " + error.message);
  }
}

// ==================================================
// ===== PUBLIC CHAT =====
// ==================================================

// Stop public chat listeners

function stopPublicChatListeners() {
  if (stopPublicMessages) {
    stopPublicMessages();
    stopPublicMessages = null;
  }

  if (stopOnlineCount) {
    stopOnlineCount();
    stopOnlineCount = null;
  }
}

// Load common public chat messages

function loadPublicChat() {
  if (!currentUser) return;

  const box = el("publicMessages");
  if (!box) return;

  if (stopPublicMessages) {
    stopPublicMessages();
    stopPublicMessages = null;
  }

  box.textContent = "Loading Public Chat...";

  stopPublicMessages = db.collection("publicMessages")
    .orderBy("createdAt", "asc")
    .limitToLast(100)
    .onSnapshot(snapshot => {

      if (!currentUser || !el("publicChat")?.classList.contains("active")) {
        return;
      }

      box.innerHTML = "";

      let lastDate = "";

      snapshot.forEach(doc => {
        const data = doc.data();

        const dateText = formatMessageDate(data.createdAt);

        if (dateText && dateText !== lastDate) {
          box.appendChild(makeDateSeparator(dateText));
          lastDate = dateText;
        }

        const mine = data.uid === currentUser.uid;

        const row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:flex-end;gap:8px;margin:12px 4px;";
        row.style.flexDirection = mine ? "row-reverse" : "row";

        const avatar = makeAvatar(
          data.name || "User",
          data.photoURL || "",
          36
        );

        const bubble = document.createElement("div");
        bubble.style.cssText =
          "padding:10px 14px;border-radius:14px;color:white;" +
          "overflow-wrap:anywhere;max-width:78%;white-space:pre-wrap;";
        bubble.style.background = mine ? "#075bea" : "#555";

        const sender = document.createElement("div");
        sender.style.cssText =
          "font-size:12px;font-weight:bold;margin-bottom:5px;";
        sender.textContent = mine ? "You" : (data.name || "User");

        const message = document.createElement("div");
        message.textContent = data.text || "";

        const time = document.createElement("div");
        time.style.cssText =
          "font-size:11px;opacity:.8;text-align:right;margin-top:5px;";
        time.textContent = formatMessageTime(data.createdAt);

        bubble.append(sender, message, time);
        row.append(avatar, bubble);
        box.appendChild(row);
      });

      if (snapshot.empty) {
        box.textContent = "Public Chat mein abhi koi message nahi. Pehla message bhejein!";
      }

      box.scrollTop = box.scrollHeight;

    }, error => {
      box.textContent = "Public Chat Error: " + error.message;
      console.log("Public Chat:", error.message);
    });
}

// Send a public message

async function sendPublicMessage() {
  if (!currentUser) {
    alert("Pehle login karein.");
    return;
  }

  const input = el("publicMessageInput");
  if (!input) return;

  const message = input.value.trim();

  if (!message) return;

  if (message.length > 1000) {
    alert("Message 1000 characters se chhota hona chahiye.");
    return;
  }

  const uid = currentUser.uid;
  const user = currentUser;

  input.disabled = true;

  try {
    const userDoc = await db.collection("users").doc(uid).get();

    if (currentUser?.uid !== uid) return;

    const profile = userDoc.exists ? userDoc.data() : {};

    await db.collection("publicMessages").add({
      text: message,
      uid,
      name: profile.name || user.displayName || "User",
      photoURL: profile.photoURL || "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    input.value = "";

  } catch (error) {
    alert("Public Message Error: " + error.message);
  } finally {
    input.disabled = false;
  }
}

// ==================================================
// ===== ONLINE USERS / PRESENCE =====
// ==================================================

// Update my online time

async function updateMyPresence() {
  if (!currentUser) return;

  const uid = currentUser.uid;

  try {
    await db.collection("users").doc(uid).set({
      lastActive: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch (error) {
    console.log("Presence Error:", error.message);
  }
}

// Start online users count

function startOnlineCount() {
  if (!currentUser) return;

  const countBox = el("publicOnlineCount");
  if (!countBox) return;

  if (stopOnlineCount) {
    stopOnlineCount();
    stopOnlineCount = null;
  }

  function listenForOnlineUsers() {
    const cutoff = new Date(Date.now() - 2 * 60 * 1000);

    stopOnlineCount = db.collection("users")
      .where("lastActive", ">", firebase.firestore.Timestamp.fromDate(cutoff))
      .onSnapshot(snapshot => {
        if (!currentUser) return;

        countBox.textContent = snapshot.size + " Online";
      }, error => {
        countBox.textContent = "Online count unavailable";
        console.log("Online count error:", error.message);
      });
  }

  listenForOnlineUsers();
}

// ==================================================
// ===== AUTH STATE =====
// ==================================================

auth.onAuthStateChanged(async user => {
  currentUser = user;

  if (user) {
    const userRef = db.collection("users").doc(user.uid);

    try {
      const userDoc = await userRef.get();

      if (currentUser?.uid !== user.uid) return;

      if (!userDoc.exists) {
        await userRef.set({
          name: user.displayName || "User",
          bio: "",
          photoURL: "",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      }

      await updateMyPresence();

      if (presenceTimer) clearInterval(presenceTimer);

      presenceTimer = setInterval(() => {
        updateMyPresence();
      }, 60000);

      go("home");

      if (stopChats) stopChats();

      stopChats = db.collection("chats")
        .where("participants", "array-contains", user.uid)
        .onSnapshot(() => {
          if (currentUser?.uid === user.uid) {
            renderChats();
          }
        }, error => {
          console.log("Chat listener:", error.message);
        });

      renderChats();

    } catch (error) {
      console.log("Login setup error:", error.message);

      const status = el("authStatus");
      if (status) {
        status.textContent = "Account setup error: " + error.message;
      }
    }

  } else {
    if (stopMessages) stopMessages();
    if (stopChats) stopChats();

    stopMessages = null;
    stopChats = null;
    activeChatId = null;

    stopPublicChatListeners();

    if (presenceTimer) {
      clearInterval(presenceTimer);
      presenceTimer = null;
    }

    go("login");
  }
});

// ==================================================
// ===== PRIVATE CHAT LIST =====
// ==================================================

async function renderChats() {
  const box = el("chatList");
  const recent = el("recentChats");

  if (!currentUser) return;

  const uid = currentUser.uid;

  try {
    const snapshot = await db.collection("chats")
      .where("participants", "array-contains", uid)
      .get();

    if (currentUser?.uid !== uid) return;

    chatsCache = [];

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const otherUid = (data.participants || []).find(id => id !== uid);

      if (!otherUid) continue;

      const userDoc = await db.collection("users").doc(otherUid).get();
      const profile = userDoc.exists ? userDoc.data() : {};

      const messages = await doc.ref.collection("messages")
        .orderBy("createdAt", "desc")
        .limit(1)
        .get();

      const lastMessage = messages.empty
        ? null : messages.docs[0].data();

      chatsCache.push({
        id: doc.id,
        otherUid,
        name: profile.name || "User",
        photoURL: profile.photoURL || "",
        lastMessage: lastMessage?.text || "Start chatting"
      });
    }

    if (currentUser?.uid !== uid) return;

    chatsCache.sort((a, b) =>
      (b.lastMessage || "").localeCompare(a.lastMessage || "")
    );

    const renderInto = target => {
      if (!target) return;

      target.innerHTML = "";

      if (!chatsCache.length) {
        target.textContent = "Abhi koi chat nahi hai.";
        return;
      }

      chatsCache.forEach(chat => {
        const row = document.createElement("div");
        row.style.cssText =
          "display:flex;align-items:center;gap:10px;" +
          "padding:12px;border-bottom:1px solid #ddd;";

        const avatar = makeAvatar(chat.name, chat.photoURL);

        const details = document.createElement("div");
        details.style.flex = "1";

        const name = document.createElement("strong");
        name.textContent = chat.name;

        const last = document.createElement("p");
        last.style.cssText = "margin:4px 0;color:#777;";
        last.textContent = chat.lastMessage;

        details.append(name, last);

        const button = document.createElement("button");
        button.textContent = "Open Chat";
        button.onclick = () => openChat(chat.id, chat.name);

        row.append(avatar, details, button);
        target.appendChild(row);
      });
    };

    renderInto(box);
    renderInto(recent);

  } catch (error) {
    if (box) box.textContent = "Error: " + error.message;
    console.log("Render chats:", error.message);
  }
}

// ==================================================
// ===== REELS =====
// ==================================================

async function loadReels() {
  const box = el("reelsFeed");
  if (!box || !currentUser) return;

  box.textContent = "Loading reels...";

  try {
    const snapshot = await db.collection("reels")
      .orderBy("createdAt", "desc")
      .limit(30)
      .get();

    box.innerHTML = "";

    if (snapshot.empty) {
      box.textContent = "Abhi koi reel nahi hai.";
      return;
    }

    snapshot.forEach(doc => {
      const data = doc.data();

      const item = document.createElement("div");
      item.style.cssText =
        "margin:12px 0;padding:10px;border:1px solid #ddd;" +
        "border-radius:12px;";

      const video = document.createElement("video");
      video.src = data.videoURL;
      video.controls = true;
      video.playsInline = true;
      video.style.cssText =
        "width:100%;max-height:450px;border-radius:10px;";

      const caption = document.createElement("p");
      caption.textContent = data.caption || "";

      item.append(video, caption);
      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = "Reels Error: " + error.message;
  }
}

async function uploadReel() {
  if (!currentUser) return;

  const fileInput = el("reelFile");
  const captionInput = el("reelCaption");
  const status = el("reelStatus");

  const file = fileInput?.files?.[0];

  if (!file) {
    status.textContent = "Video select karo.";
    return;
  }

  if (!file.type.startsWith("video/")) {
    status.textContent = "Video file select karo.";
    return;
  }

  status.textContent = "Uploading video...";

  try {
    const form = new FormData();
    form.append("file", file);
    form.append("upload_preset", UPLOAD_PRESET);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`,
      { method: "POST", body: form }
    );

    const result = await response.json();

    if (!response.ok || !result.secure_url) {
      throw new Error(result.error?.message || "Video upload failed.");
    }

    await db.collection("reels").add({
      uid: currentUser.uid,
      videoURL: result.secure_url,
      caption: captionInput?.value.trim() || "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    status.textContent = "Reel uploaded successfully.";
    fileInput.value = "";

    if (captionInput) captionInput.value = "";

    loadReels();

  } catch (error) {
    status.textContent = "Upload Error: " + error.message;
  }
}

// ==================================================
// ===== GLOBAL FUNCTIONS =====
// ==================================================

window.kaiLogin = kaiLogin;
window.createAccount = createAccount;
window.resetPassword = resetPassword;
window.logout = logout;
window.go = go;
window.sendMessage = sendMessage;
window.openChat = openChat;
window.startChat = startChat;
window.saveProfile = saveProfile;
window.uploadReel = uploadReel;
window.loadUsers = loadUsers;
window.showFollowList = showFollowList;
window.toggleFollow = toggleFollow;
window.showProfile = showProfile;
window.renderChats = renderChats;
window.loadReels = loadReels;
window.loadPublicChat = loadPublicChat;
window.sendPublicMessage = sendPublicMessage;
window.updateMyPresence = updateMyPresence;
window.startOnlineCount = startOnlineCount;
