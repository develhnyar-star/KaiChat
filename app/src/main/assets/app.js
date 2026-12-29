// KaiChat — Login, Chat and Profile

const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605884",
  appId: "1:137479605884:web:71eb51cadca146aed283f9"
};

const KAI_CHAT_LOGO =
  "https://res.cloudinary.com/ll8ijq0e/image/upload/f_auto,q_auto/1000050742";

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;
let currentChatId = null;
let currentChatUser = null;
let messageListener = null;
let chatListener = null;

function el(id) {
  return document.getElementById(id);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function setStatus(message) {
  if (el("authStatus")) {
    el("authStatus").textContent = message;
  }
}

// ---------- NAVIGATION ----------

function go(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  if (el(page)) el(page).classList.add("active");

  if (page !== "chat" && messageListener) {
    messageListener();
    messageListener = null;
  }

  if (page !== "chats" && chatListener) {
    chatListener();
    chatListener = null;
  }

  if (page === "users") loadUsers();
  if (page === "chats") loadChats();
  if (page === "home") loadRecentChats();
  if (page === "profile") showProfile();
}

window.go = go;

// ---------- LOGIN ----------

async function kaiLogin() {
  const email = el("loginEmail").value.trim();
  const password = el("loginPassword").value;

  if (!email || !password) {
    setStatus("Email aur password enter karo.");
    return;
  }

  try {
    setStatus("Logging in...");
    await auth.signInWithEmailAndPassword(email, password);
    setStatus("");
  } catch (error) {
    setStatus(error.message);
  }
}

window.kaiLogin = kaiLogin;
window.login = kaiLogin;

// ---------- SIGNUP ----------

async function createAccount() {
  const name = el("signupName").value.trim();
  const email = el("signupEmail").value.trim();
  const password = el("signupPassword").value;

  if (!name || !email || !password) {
    alert("Sab fields fill karo.");
    return;
  }

  if (password.length < 6) {
    alert("Password kam se kam 6 characters ka ho.");
    return;
  }

  try {
    const result = await auth.createUserWithEmailAndPassword(
      email, password
    );

    await result.user.updateProfile({
      displayName: name
    });

    await db.collection("users").doc(result.user.uid).set({
      uid: result.user.uid,
      name: name,
      email: email,
      bio: "",
      photoURL: "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    go("home");
    alert("Account created.");
  } catch (error) {
    alert(error.message);
  }
}

window.createAccount = createAccount;

// ---------- PASSWORD RESET ----------

async function resetPassword() {
  const email = el("loginEmail").value.trim();

  if (!email) {
    setStatus("Pehle email enter karo.");
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    setStatus("Password reset email sent.");
  } catch (error) {
    setStatus(error.message);
  }
}

window.resetPassword = resetPassword;

// ---------- LOGOUT ----------

async function logout() {
  try {
    if (messageListener) messageListener();
    if (chatListener) chatListener();

    messageListener = null;
    chatListener = null;
    currentChatId = null;
    currentChatUser = null;

    await auth.signOut();
  } catch (error) {
    alert(error.message);
  }
}

window.logout = logout;

// ---------- AUTH STATE ----------

auth.onAuthStateChanged(async user => {
  currentUser = user;

  el("appHeader").style.display = user ? "flex" : "none";
  el("bottomNav").classList.toggle("hidden", !user);

  if (!user) {
    go("login");
    return;
  }

  try {
    const ref = db.collection("users").doc(user.uid);
    const doc = await ref.get();

    if (!doc.exists) {
      await ref.set({
        uid: user.uid,
        name: user.displayName || "KaiChat User",
        email: user.email || "",
        bio: "",
        photoURL: ""
      }, { merge: true });
    }

    go("home");
  } catch (error) {
    go("home");
    alert("Profile load error: " + error.message);
  }
});

// ---------- FIND USERS ----------

async function loadUsers() {
  const list = el("usersList");
  if (!list || !currentUser) return;

  list.textContent = "Loading users...";

  try {
    const snapshot = await db.collection("users").get();
    list.innerHTML = "";

    snapshot.forEach(doc => {
      if (doc.id === currentUser.uid) return;

      const user = doc.data();
      const card = document.createElement("div");
      card.className = "user-card";

      const img = document.createElement("img");
      img.src = user.photoURL || KAI_CHAT_LOGO;
      img.style.cssText =
        "width:48px;height:48px;border-radius:50%;object-fit:cover";

      const name = document.createElement("strong");
      name.textContent = user.name || "KaiChat User";

      const button = document.createElement("button");
      button.textContent = "Message";
      button.onclick = () => startChat(doc.id);

      card.append(img, name, button);
      list.appendChild(card);
    });

    if (!list.children.length) {
      list.textContent = "No other users found.";
    }
  } catch (error) {
    list.textContent = error.message;
  }
}

// ---------- START CHAT ----------

async function startChat(uid) {
  if (!currentUser || uid === currentUser.uid) return;

  try {
    const other = await db.collection("users").doc(uid).get();

    if (!other.exists) {
      alert("User nahi mila.");
      return;
    }

    currentChatUser = other.data();

    const ids = [currentUser.uid, uid].sort();
    const chatId = ids.join("_");
    const ref = db.collection("chats").doc(chatId);

    await ref.set({
      participants: ids,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    currentChatId = chatId;
    el("chatName").textContent = currentChatUser.name || "Chat";
    el("chatPresence").textContent = "";
    el("messageInput").value = "";

    go("chat");
    loadMessages();
  } catch (error) {
    alert("Chat error: " + error.message);
  }
}

window.startChat = startChat;
window.openExistingChat = startChat;

// ---------- CHAT LIST ----------

function renderChatList(snapshot, list) {
  if (!currentUser) return;

  list.innerHTML = "";

  const docs = snapshot.docs.slice().sort((a, b) => {
    const at = a.data().updatedAt?.toMillis?.() || 0;
    const bt = b.data().updatedAt?.toMillis?.() || 0;
    return bt - at;
  });

  if (!docs.length) {
    list.textContent = "No chats yet.";
    return;
  }

  docs.forEach(async doc => {
    const data = doc.data();
    const otherId = (data.participants || [])
      .find(id => id !== currentUser.uid);

    if (!otherId) return;

    const card = document.createElement("div");
    card.className = "chat-card";

    const name = document.createElement("strong");
    name.textContent = "KaiChat User";

    const preview = document.createElement("p");
    preview.textContent = data.lastMessage || "Start chatting";

    const button = document.createElement("button");
    button.textContent = "Open Chat";
    button.onclick = () => startChat(otherId);

    card.append(name, preview, button);
    list.appendChild(card);

    try {
      const other = await db.collection("users").doc(otherId).get();
      if (other.exists) {
        name.textContent = other.data().name || "KaiChat User";
      }
    } catch (error) {
      console.error(error);
    }
  });
}

function loadChats() {
  const list = el("chatList");
  if (!list || !currentUser) return;

  if (chatListener) chatListener();

  list.textContent = "Loading chats...";

  chatListener = db.collection("chats")
    .where("participants", "array-contains", currentUser.uid)
    .onSnapshot(snapshot => {
      renderChatList(snapshot, list);
    }, error => {
      list.textContent = error.message;
    });
}

async function loadRecentChats() {
  const list = el("recentChats");
  if (!list || !currentUser) return;

  try {
    const snapshot = await db.collection("chats")
      .where("participants", "array-contains", currentUser.uid)
      .get();

    renderChatList(snapshot, list);
  } catch (error) {
    list.textContent = error.message;
  }
}

// ---------- MESSAGES ----------

function loadMessages() {
  const box = el("messages");
  if (!box || !currentChatId) return;

  if (messageListener) messageListener();

  box.textContent = "Loading messages...";

  messageListener = db.collection("chats")
    .doc(currentChatId)
    .collection("messages")
    .orderBy("createdAt", "asc")
    .onSnapshot(snapshot => {
      box.innerHTML = "";

      snapshot.forEach(doc => {
        const message = doc.data();

        const mine =
          (message.senderId || message.uid) === currentUser?.uid;

        const row = document.createElement("div");
        row.style.textAlign = mine ? "right" : "left";
        row.style.margin = "10px";

        const bubble = document.createElement("span");
        bubble.style.cssText =
          "display:inline-block;padding:10px;border-radius:12px;" +
          "color:#111;max-width:85%;overflow-wrap:anywhere;";

        bubble.style.background = mine ? "#d6f8d6" : "#eeeeee";
        bubble.textContent = message.text || "";

        row.appendChild(bubble);
        box.appendChild(row);
      });

      box.scrollTop = box.scrollHeight;
    }, error => {
      box.textContent = "Messages error: " + error.message;
    });
}

async function sendMessage() {
  const input = el("messageInput");
  const text = input.value.trim();

  if (!currentUser || !currentChatId || !text) return;

  if (text.length > 1000) {
    alert("Message 1000 characters se chhota rakho.");
    return;
  }

  const chatId = currentChatId;
  const uid = currentUser.uid;

  try {
    await db.collection("chats")
      .doc(chatId)
      .collection("messages")
      .add({
        senderId: uid,
        text: text,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

    input.value = "";

    await db.collection("chats").doc(chatId).set({
      lastMessage: text,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

  } catch (error) {
    alert("Message error: " + error.message);
  }
}

window.sendMessage = sendMessage;

// ---------- PROFILE ----------

async function showProfile() {
  const box = el("profileContent");
  if (!box || !currentUser) return;

  try {
    const doc = await db.collection("users")
      .doc(currentUser.uid).get();

    const data = doc.exists ? doc.data() : {};

    const name = data.name || currentUser.displayName || "";
    const bio = data.bio || "";
    const photo = data.photoURL || KAI_CHAT_LOGO;

    box.innerHTML = `
      <div style="text-align:center;padding:15px;">
        <img id="profilePhotoPreview"
          src="${escapeHTML(photo)}"
          style="width:110px;height:110px;border-radius:50%;object-fit:cover;">

        <input id="editProfileName"
          type="text"
          placeholder="Your name"
          value="${escapeHTML(name)}">

        <textarea id="editProfileBio"
          placeholder="Your bio">${escapeHTML(bio)}</textarea>

        <input id="profilePhotoFile"
          type="file"
          accept="image/png,image/jpeg,image/webp">

        <button onclick="saveProfile()">Save Profile</button>
        <p id="profileStatus"></p>
      </div>
    `;

    el("profilePhotoFile").addEventListener("change", function() {
      const file = this.files[0];
      if (!file) return;

      const reader = new FileReader();

      reader.onload = event => {
        el("profilePhotoPreview").src = event.target.result;
        el("profileStatus").textContent =
          "Photo preview only. Online upload not configured.";
      };

      reader.readAsDataURL(file);
    });

  } catch (error) {
    box.textContent = error.message;
  }
}

async function saveProfile() {
  if (!currentUser) return;

  const name = el("editProfileName").value.trim();
  const bio = el("editProfileBio").value.trim();
  const status = el("profileStatus");

  if (!name) {
    status.textContent = "Name enter karo.";
    return;
  }

  try {
    await db.collection("users").doc(currentUser.uid).set({
      name: name,
      bio: bio,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await currentUser.updateProfile({
      displayName: name
    });

    status.textContent = "Name aur bio save ho gaye.";
  } catch (error) {
    status.textContent = error.message;
  }
}

window.showProfile = showProfile;
window.saveProfile = saveProfile;

// ---------- REELS ----------

function uploadReel() {
  el("reelStatus").textContent =
    "Video upload abhi configure nahi hai.";
}

window.uploadReel = uploadReel;
