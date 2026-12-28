// =====================================
// KAICHAT - COMPLETE APP.JS
// Firebase Auth + Firestore Chat + Profile
// =====================================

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

// ---------- HELPERS ----------

function getElement(id) {
  return document.getElementById(id);
}

function escapeHTML(value) {
  return String(value || "").replace(/[&<>"']/g, function(c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c];
  });
}

function setStatus(message) {
  const status = getElement("authStatus");
  if (status) status.textContent = message;
}

function showApp() {
  const header = getElement("appHeader");
  const nav = getElement("bottomNav");

  if (header) header.style.display = currentUser ? "flex" : "none";
  if (nav) nav.classList.toggle("hidden", !currentUser);
}

// ---------- NAVIGATION ----------

function go(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  const target = getElement(page);
  if (target) target.classList.add("active");

  if (page === "users") loadUsers();
  if (page === "chats") loadChats();
  if (page === "home") loadRecentChats();
  if (page === "profile") showProfile();
}

window.go = go;

// ---------- LOGIN ----------

async function kaiLogin() {
  const email = getElement("loginEmail")?.value.trim();
  const password = getElement("loginPassword")?.value;

  if (!email || !password) {
    setStatus("Email aur password enter karein.");
    return;
  }

  try {
    setStatus("Logging in...");

    await auth.signInWithEmailAndPassword(email, password);

    setStatus("Login successful.");
  } catch (error) {
    setStatus(error.message);
  }
}

window.kaiLogin = kaiLogin;
window.login = kaiLogin;

// ---------- CREATE ACCOUNT ----------

async function createAccount() {
  const name = getElement("signupName")?.value.trim();
  const email = getElement("signupEmail")?.value.trim();
  const password = getElement("signupPassword")?.value;

  if (!name || !email || !password) {
    alert("Please fill all fields.");
    return;
  }

  if (password.length < 6) {
    alert("Password must be at least 6 characters.");
    return;
  }

  try {
    const result = await auth.createUserWithEmailAndPassword(
      email,
      password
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
    });

    alert("Account created successfully.");
  } catch (error) {
    alert(error.message);
  }
}

window.createAccount = createAccount;

// ---------- PASSWORD RESET ----------

async function resetPassword() {
  const email = getElement("loginEmail")?.value.trim();

  if (!email) {
    alert("Pehle email enter karein.");
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    alert("Password reset email bhej di gayi hai.");
  } catch (error) {
    alert(error.message);
  }
}

window.resetPassword = resetPassword;

// ---------- LOGOUT ----------

async function logout() {
  try {
    if (messageListener) messageListener();
    if (chatListener) chatListener();

    await auth.signOut();
    currentChatId = null;
    currentChatUser = null;
    go("login");
  } catch (error) {
    alert(error.message);
  }
}

window.logout = logout;

// ---------- AUTH STATE ----------

auth.onAuthStateChanged(async user => {
  currentUser = user;
  showApp();

  if (user) {
    try {
      const userRef = db.collection("users").doc(user.uid);
      const userDoc = await userRef.get();

      if (!userDoc.exists) {
        await userRef.set({
          uid: user.uid,
          name: user.displayName || "KaiChat User",
          email: user.email || "",
          bio: "",
          photoURL: ""
        }, { merge: true });
      }

      go("home");
      loadUsers();
      loadRecentChats();
    } catch (error) {
      console.error("User setup:", error);
    }
  } else {
    go("login");
  }
});

// ---------- FIND PEOPLE ----------

async function loadUsers() {
  const list = getElement("usersList");
  if (!list || !currentUser) return;

  list.innerHTML = "Loading users...";

  try {
    const snapshot = await db.collection("users").get();

    list.innerHTML = "";

    snapshot.forEach(doc => {
      const user = doc.data();

      if (doc.id === currentUser.uid) return;

      const name = escapeHTML(user.name || "KaiChat User");
      const email = escapeHTML(user.email || "");
      const photo = escapeHTML(user.photoURL || KAI_CHAT_LOGO);

      list.innerHTML += `
        <div class="user-card">
          <img src="${photo}"
               style="width:48px;height:48px;border-radius:50%;object-fit:cover;">
          <span>${name}</span>
          <small>${email}</small>
          <button onclick="startChat('${doc.id}')">
            Message
          </button>
        </div>
      `;
    });

    if (!list.innerHTML) list.innerHTML = "No other users found.";
  } catch (error) {
    list.textContent = "Users load nahi hue: " + error.message;
  }
}

// ---------- START CHAT ----------

async function startChat(uid) {
  if (!currentUser || !uid) return;

  try {
    const otherDoc = await db.collection("users").doc(uid).get();

    if (!otherDoc.exists) {
      alert("User nahi mila.");
      return;
    }

    currentChatUser = {
      uid: uid,
      ...otherDoc.data()
    };

    const ids = [currentUser.uid, uid].sort();
    currentChatId = ids.join("_");

    await db.collection("chats").doc(currentChatId).set({
      participants: ids,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    const chatName = getElement("chatName");
    if (chatName) {
      chatName.textContent = currentChatUser.name || "Chat";
    }

    go("chat");
    loadMessages();
  } catch (error) {
    alert("Chat open nahi hui: " + error.message);
  }
}

window.startChat = startChat;

// ---------- LOAD CHATS ----------

async function loadChats() {
  const list = getElement("chatList");
  if (!list || !currentUser) return;

  list.innerHTML = "Loading chats...";

  if (chatListener) chatListener();

  try {
    chatListener = db.collection("chats")
      .where("participants", "array-contains", currentUser.uid)
      .onSnapshot(async snapshot => {
        list.innerHTML = "";

        const chats = snapshot.docs.sort((a, b) => {
          const at = a.data().updatedAt?.toMillis?.() || 0;
          const bt = b.data().updatedAt?.toMillis?.() || 0;
          return bt - at;
        });

        for (const doc of chats) {
          const data = doc.data();
          const otherId = (data.participants || [])
            .find(id => id !== currentUser.uid);

          if (!otherId) continue;

          const otherDoc = await db.collection("users")
            .doc(otherId).get();

          const other = otherDoc.exists ? otherDoc.data() : {};
          const name = escapeHTML(other.name || "KaiChat User");

          list.innerHTML += `
            <div class="chat-card">
              <strong>${name}</strong>
              <p>${escapeHTML(data.lastMessage || "Start chatting")}</p>
              <button onclick="openExistingChat('${otherId}')">
                Open Chat
              </button>
            </div>
          `;
        }

        if (!chats.length) list.innerHTML = "No chats yet.";
      }, error => {
        list.textContent = "Chats load nahi hue: " + error.message;
      });
  } catch (error) {
    list.textContent = error.message;
  }
}

async function openExistingChat(uid) {
  await startChat(uid);
}

window.openExistingChat = openExistingChat;

// ---------- RECENT CHATS ----------

async function loadRecentChats() {
  const list = getElement("recentChats");
  if (!list || !currentUser) return;

  try {
    const snapshot = await db.collection("chats")
      .where("participants", "array-contains", currentUser.uid)
      .get();

    list.innerHTML = "";

    const chats = snapshot.docs.slice(0, 5);

    for (const doc of chats) {
      const data = doc.data();
      const otherId = (data.participants || [])
        .find(id => id !== currentUser.uid);

      if (!otherId) continue;

      const otherDoc = await db.collection("users")
        .doc(otherId).get();

      const name = otherDoc.exists
        ? escapeHTML(otherDoc.data().name || "KaiChat User")
        : "KaiChat User";

      list.innerHTML += `
        <div>
          <strong>${name}</strong>
          <p>${escapeHTML(data.lastMessage || "Start chatting")}</p>
          <button onclick="openExistingChat('${otherId}')">Open</button>
        </div>
      `;
    }

    if (!chats.length) list.textContent = "No recent chats.";
  } catch (error) {
    list.textContent = error.message;
  }
}

// ---------- MESSAGES ----------

function loadMessages() {
  const box = getElement("messages");
  if (!box || !currentChatId) return;

  if (messageListener) messageListener();

  box.innerHTML = "Loading messages...";

  messageListener = db.collection("chats")
    .doc(currentChatId)
    .collection("messages")
    .orderBy("createdAt", "asc")
    .onSnapshot(snapshot => {
      box.innerHTML = "";

      snapshot.forEach(doc => {
        const message = doc.data();
        const mine = message.uid === currentUser.uid;

        box.innerHTML += `
          <div style="
            text-align:${mine ? "right" : "left"};
            margin:10px;
          ">
            <span style="
              display:inline-block;
              padding:10px;
              border-radius:12px;
              background:${mine ? "#d6f8d6" : "#eeeeee"};
              color:#111;
            ">
              ${escapeHTML(message.text)}
            </span>
          </div>
        `;
      });

      box.scrollTop = box.scrollHeight;
    }, error => {
      box.textContent = "Messages load nahi hue: " + error.message;
    });
}

async function sendMessage() {
  const input = getElement("messageInput");
  const text = input?.value.trim();

  if (!currentUser || !currentChatId || !text) return;

  try {
    await db.collection("chats")
      .doc(currentChatId)
      .collection("messages")
      .add({
        uid: currentUser.uid,
        text: text,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

    await db.collection("chats").doc(currentChatId).set({
      lastMessage: text,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    input.value = "";
  } catch (error) {
    alert("Message send nahi hua: " + error.message);
  }
}

window.sendMessage = sendMessage;

// ---------- PROFILE ----------

async function showProfile() {
  const box = getElement("profileContent");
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

        <h3>${escapeHTML(name)}</h3>

        <input id="editProfileName"
               type="text"
               placeholder="Your name"
               value="${escapeHTML(name)}">

        <textarea id="editProfileBio"
                  placeholder="Write your bio">${escapeHTML(bio)}</textarea>

        <input id="profilePhotoFile"
               type="file"
               accept="image/png,image/jpeg,image/webp">

        <button onclick="saveProfile()">Save Profile</button>
        <p id="profileStatus"></p>
      </div>
    `;

    const fileInput = getElement("profilePhotoFile");

    fileInput?.addEventListener("change", function() {
      const file = this.files?.[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        alert("Please select an image.");
        return;
      }

      const reader = new FileReader();

      reader.onload = event => {
        const preview = getElement("profilePhotoPreview");
        if (preview) preview.src = event.target.result;
      };

      reader.readAsDataURL(file);
    });

  } catch (error) {
    box.textContent = error.message;
  }
}

async function saveProfile() {
  if (!currentUser) return;

  const name = getElement("editProfileName")?.value.trim();
  const bio = getElement("editProfileBio")?.value.trim();
  const status = getElement("profileStatus");

  if (!name) {
    if (status) status.textContent = "Name enter karein.";
    return;
  }

  try {
    if (status) status.textContent = "Saving...";

    await db.collection("users").doc(currentUser.uid).set({
      name: name,
      bio: bio,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await currentUser.updateProfile({
      displayName: name
    });

    if (status) status.textContent = "Profile saved successfully.";
  } catch (error) {
    if (status) status.textContent = error.message;
  }
}

window.showProfile = showProfile;
window.saveProfile = saveProfile;

// ---------- REELS ----------

function uploadReel() {
  const status = getElement("reelStatus");

  if (status) {
    status.textContent =
      "Video upload abhi configure nahi hai. Iske liye video hosting setup chahiye.";
  }
}

window.uploadReel = uploadReel;
