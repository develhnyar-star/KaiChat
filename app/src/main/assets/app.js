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
const KAI_CHAT_LOGO = "";

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;
let activeChatId = null;
let stopMessages = null;
let stopChats = null;
let chatsCache = [];

function el(id) {
  return document.getElementById(id);
}

function go(page) {
  if (stopMessages && page !== "chat") {
    stopMessages();
    stopMessages = null;
  }

  document.querySelectorAll(".page").forEach(p => {
    p.classList.remove("active");
  });

  if (el(page)) {
    el(page).classList.add("active");
  }

  if (page === "users") loadUsers();
  if (page === "profile") showProfile();
  if (page === "chats") renderChats();
  if (page === "home") renderChats();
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

// ===== CREATE ACCOUNT =====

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
    const result =
      await auth.createUserWithEmailAndPassword(
        email, password
      );

    await result.user.updateProfile({
      displayName: name
    });

    await db.collection("users")
      .doc(result.user.uid)
      .set({
        name: name,
        bio: "",
        photoURL: "",
        updatedAt:
          firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });

    go("home");

  } catch (error) {
    alert("Error: " + error.message);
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
    await auth.signOut();
  } catch (error) {
    alert(error.message);
  }
}

// ===== PROFILE =====

async function showProfile() {
  const box = el("profileContent");

  if (!box || !currentUser) return;

  box.textContent = "Loading profile...";

  try {
    const doc = await db.collection("users")
      .doc(currentUser.uid).get();

    const data = doc.exists ? doc.data() : {};

    box.innerHTML = "";

    const name = document.createElement("input");
    name.id = "editProfileName";
    name.placeholder = "Your name";
    name.value = data.name || currentUser.displayName || "";

    const bio = document.createElement("textarea");
    bio.id = "editProfileBio";
    bio.placeholder = "Your bio";
    bio.value = data.bio || "";

    const photo = document.createElement("img");
    photo.id = "profilePhotoPreview";
    photo.style.cssText =
      "width:110px;height:110px;border-radius:50%;object-fit:cover;";

    if (data.photoURL) {
      photo.src = data.photoURL;
    } else {
      photo.style.display = "none";
    }

    const file = document.createElement("input");
    file.id = "profilePhotoFile";
    file.type = "file";
    file.accept = "image/png,image/jpeg,image/webp";

    file.onchange = function() {
      if (!file.files[0]) return;

      const reader = new FileReader();

      reader.onload = function(e) {
        photo.src = e.target.result;
        photo.style.display = "inline-block";
      };

      reader.readAsDataURL(file.files[0]);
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

  const uid = currentUser.uid;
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
        throw new Error(
          result.error?.message || "Photo upload failed."
        );
      }

      profile.photoURL = result.secure_url;
    }

    await db.collection("users").doc(uid).set({
      ...profile,
      updatedAt:
        firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await currentUser.updateProfile({
      displayName: name
    });

    status.textContent = "Profile saved.";

  } catch (error) {
    status.textContent = "Error: " + error.message;
  } finally {
    button.disabled = false;
  }
}

// ===== FIND PEOPLE =====

async function loadUsers() {
  const box = el("usersList");

  if (!box || !currentUser) return;

  box.textContent = "Loading users...";

  try {
    const snapshot = await db.collection("users").get();

    box.innerHTML = "";

    let count = 0;

    snapshot.forEach(doc => {
      if (doc.id === currentUser.uid) return;

      const data = doc.data();
      count++;

      const button = document.createElement("button");

      button.textContent =
        "👤 " + (data.name || "User") + " — Chat";

      button.style.display = "block";
      button.style.width = "100%";
      button.style.marginBottom = "10px";

      button.onclick = () =>
        startChat(doc.id, data.name || "User");

      box.appendChild(button);
    });

    if (!count) {
      box.textContent = "Abhi koi doosra user nahi hai.";
    }

  } catch (error) {
    box.textContent = "Error: " + error.message;
  }
}

// ===== START CHAT =====

async function startChat(otherUid, otherName) {
  if (!currentUser || otherUid === currentUser.uid) return;

  try {
    const participants =
      [currentUser.uid, otherUid].sort();

    const chatId = participants.join("_");

    await db.collection("chats").doc(chatId).set({
      participants: participants
    }, { merge: true });

    openChat(chatId, otherName);

  } catch (error) {
    alert("Chat Error: " + error.message);
  }
}

// ===== OPEN CHAT =====

function openChat(chatId, name) {
  if (!currentUser) return;

  if (stopMessages) {
    stopMessages();
    stopMessages = null;
  }

  activeChatId = chatId;

  el("chatName").textContent = name;
  el("chatPresence").textContent = "";
  el("messageInput").value = "";
  el("messages").textContent = "Loading messages...";

  go("chat");

  stopMessages = db.collection("chats")
    .doc(chatId)
    .collection("messages")
    .orderBy("createdAt", "asc")
    .onSnapshot(snapshot => {
      const box = el("messages");
      box.innerHTML = "";

      snapshot.forEach(doc => {
        const data = doc.data();

        const message = document.createElement("div");

        const mine = data.senderId === currentUser?.uid;

        message.textContent =
          (mine ? "You: " : name + ": ") + data.text;

        message.style.padding = "10px";
        message.style.margin = "6px 0";
        message.style.borderRadius = "10px";
        message.style.background =
          mine ? "#075eaa" : "#555";
        message.style.color = "#fff";
        message.style.textAlign = mine ? "right" : "left";
        message.style.overflowWrap = "anywhere";

        box.appendChild(message);
      });

      if (snapshot.empty) {
        box.textContent = "Abhi koi message nahi hai.";
      }

      box.scrollTop = box.scrollHeight;

    }, error => {
      el("messages").textContent =
        "Error: " + error.message;
    });
}

// ===== SEND MESSAGE =====

async function sendMessage() {
  if (!currentUser || !activeChatId) return;

  const input = el("messageInput");
  const text = input.value.trim();

  if (!text) return;

  if (text.length > 1000) {
    alert("Message 1000 characters se chhota rakho.");
    return;
  }

  const chatId = activeChatId;

  input.value = "";

  try {
    await db.collection("chats")
      .doc(chatId)
      .collection("messages")
      .add({
        senderId: currentUser.uid,
        text: text,
        createdAt:
          firebase.firestore.FieldValue.serverTimestamp()
      });

  } catch (error) {
    if (!input.value) input.value = text;
    alert("Send Error: " + error.message);
  }
}

// ===== MY CHATS =====

function listenChats() {
  if (stopChats) stopChats();

  if (!currentUser) return;

  stopChats = db.collection("chats")
    .where("participants", "array-contains", currentUser.uid)
    .onSnapshot(snapshot => {
      chatsCache = [];

      snapshot.forEach(doc => {
        chatsCache.push({
          id: doc.id,
          participants: doc.data().participants
        });
      });

      renderChats();

    }, error => {
      el("chatList").textContent =
        "Error: " + error.message;
    });
}

async function renderChats() {
  if (!currentUser) return;

  const uid = currentUser.uid;
  const list = el("chatList");
  const recent = el("recentChats");

  if (!list || !recent) return;

  list.innerHTML = "";
  recent.innerHTML = "";

  if (!chatsCache.length) {
    list.textContent = "Abhi koi chat nahi hai.";
    recent.textContent = "Abhi koi chat nahi hai.";
    return;
  }

  for (const chat of chatsCache) {
    const otherUid =
      chat.participants.find(id => id !== uid);

    if (!otherUid) continue;

    let name = "User";

    try {
      const doc = await db.collection("users")
        .doc(otherUid).get();

      if (doc.exists) {
        name = doc.data().name || "User";
      }
    } catch (error) {
      console.log(error.message);
    }

    if (currentUser?.uid !== uid) return;

    [list, recent].forEach(box => {
      const button = document.createElement("button");

      button.textContent = "💬 " + name;
      button.style.display = "block";
      button.style.width = "100%";
      button.style.marginBottom = "10px";

      button.onclick = () => openChat(chat.id, name);

      box.appendChild(button);
    });
  }
}

// ===== AUTH STATE =====

auth.onAuthStateChanged(user => {
  if (stopMessages) stopMessages();
  if (stopChats) stopChats();

  stopMessages = null;
  stopChats = null;
  activeChatId = null;
  chatsCache = [];

  currentUser = user;

  el("appHeader").style.display =
    user ? "block" : "none";

  el("bottomNav").classList.toggle("hidden", !user);

  go(user ? "home" : "login");

  if (user) listenChats();
});

// ===== GLOBAL FUNCTIONS =====

window.kaiLogin = kaiLogin;
window.createAccount = createAccount;
window.resetPassword = resetPassword;
window.logout = logout;
window.go = go;
window.showProfile = showProfile;
window.saveProfile = saveProfile;
window.sendMessage = sendMessage;

// Reels upload is not implemented in this version.
window.uploadReel = function() {
  el("reelStatus").textContent =
    "Reels upload abhi available nahi hai.";
};
