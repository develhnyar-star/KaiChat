// =====================================
// KAICHAT APP.JS
// Version 1.2
// =====================================

const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605884",
  appId: "1:137479605884:web:71eb51cadca146aed283f9",
  databaseURL: "https://kaichat-bcf0b-default-rtdb.firebaseio.com"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();
const rtdb = firebase.database();

let currentUser = null;
let selectedUser = null;
let currentChat = null;
let unsubscribeMessages = null;
let selectedPic = "";
let presenceRef = null;
let connectionRef = null;
let connectionHandler = null;
let chatPresenceRef = null;
let chatPresenceHandler = null;

const placeholder = "https://placehold.co/100x100?text=User";

// =====================================
// PAGE NAVIGATION
// =====================================

function go(page) {
  if (!currentUser && !["login", "signup"].includes(page)) return;

  const target = document.getElementById(page);
  if (!target) return;

  document.querySelectorAll(".page").forEach(p => {
    p.classList.remove("active");
  });

  target.classList.add("active");

  const privatePage = ["login", "signup", "chat", "userProfile"].includes(page);

  document.getElementById("bottom").classList.toggle(
    "hidden",
    !currentUser || privatePage
  );

  document.getElementById("app-header").style.display =
    currentUser && !privatePage ? "flex" : "none";

  if (page !== "chat") {
    if (unsubscribeMessages) unsubscribeMessages();
    unsubscribeMessages = null;
    stopChatPresence();
  }

  if (page === "users") loadUsers();
  if (page === "profile") showProfile();
  if (page === "edit") loadEdit();
  if (page === "chats") loadChats();
  if (page === "home") loadRecentChats();
}

// =====================================
// TIME AND PRESENCE
// =====================================

function formatTime(value) {
  if (!value) return "";

  let date;

  if (typeof value === "number") {
    date = new Date(value);
  } else if (value.toDate) {
    date = value.toDate();
  } else {
    return "";
  }

  if (isNaN(date.getTime())) return "";

  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });
}

function presenceText(status) {
  if (!status) {
    return '<span class="offline">● Offline</span>';
  }

  if (status.isOnline) {
    return '<span class="online">● Active</span>';
  }

  const time = formatTime(status.lastSeen);

  return '<span class="offline">● Offline</span>' +
    (time ? " · Last seen " + time : "");
}

async function getPresence(uid) {
  try {
    const snap = await rtdb.ref("status/" + uid).once("value");
    return snap.val() || null;
  } catch (e) {
    console.error("Presence error:", e);
    return null;
  }
}

function startPresence(uid) {
  stopPresence();

  presenceRef = rtdb.ref("status/" + uid);
  connectionRef = rtdb.ref(".info/connected");

  connectionHandler = snap => {
    if (snap.val() !== true) return;

    const offlineData = {
      isOnline: false,
      lastSeen: firebase.database.ServerValue.TIMESTAMP
    };

    presenceRef.onDisconnect().set(offlineData).then(() => {
      return presenceRef.set({
        isOnline: true,
        lastSeen: firebase.database.ServerValue.TIMESTAMP
      });
    }).catch(e => console.error("Presence update:", e));
  };

  connectionRef.on("value", connectionHandler);
}

async function stopPresence() {
  if (connectionRef && connectionHandler) {
    connectionRef.off("value", connectionHandler);
  }

  if (presenceRef) {
    try {
      await presenceRef.set({
        isOnline: false,
        lastSeen: firebase.database.ServerValue.TIMESTAMP
      });
    } catch (e) {
      console.error(e);
    }
  }

  connectionRef = null;
  connectionHandler = null;
  presenceRef = null;
}

function watchChatPresence(uid) {
  stopChatPresence();

  chatPresenceRef = rtdb.ref("status/" + uid);

  chatPresenceHandler = snap => {
    document.getElementById("chatPresence").innerHTML =
      presenceText(snap.val());
  };

  chatPresenceRef.on("value", chatPresenceHandler);
}

function stopChatPresence() {
  if (chatPresenceRef && chatPresenceHandler) {
    chatPresenceRef.off("value", chatPresenceHandler);
  }

  chatPresenceRef = null;
  chatPresenceHandler = null;
}

// =====================================
// ACCOUNT: SIGNUP
// =====================================

async function signup() {
  const name = document.getElementById("newName").value.trim();
  const email = document.getElementById("newEmail").value.trim();
  const password = document.getElementById("newPassword").value;

  if (!name || !email || !password) {
    alert("Fill all fields.");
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

    await db.collection("users").doc(result.user.uid).set({
      username: name,
      email: email,
      bio: "",
      photoURL: "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    alert("Account created successfully!");

  } catch (e) {
    alert("Signup error: " + e.message);
  }
}

// =====================================
// ACCOUNT: LOGIN
// =====================================

async function login() {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  if (!email || !password) {
    alert("Enter email and password.");
    return;
  }

  try {
    await auth.signInWithEmailAndPassword(email, password);
  } catch (e) {
    alert("Login error: " + e.message);
  }
}

// =====================================
// GOOGLE LOGIN
// =====================================

async function googleLogin() {
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    await auth.signInWithPopup(provider);
  } catch (e) {
    alert("Google Login error: " + e.message);
  }
}

// =====================================
// FORGOT PASSWORD
// =====================================

async function resetPassword() {
  const email = document.getElementById("loginEmail").value.trim();

  if (!email) {
    alert("Enter your email address first.");
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    alert("Password reset email sent. Check your inbox.");
  } catch (e) {
    alert("Password reset error: " + e.message);
  }
}

// =====================================
// LOGOUT
// =====================================

async function logout() {
  try {
    await stopPresence();
    await auth.signOut();
  } catch (e) {
    alert("Logout error: " + e.message);
  }
}

// =====================================
// AUTHENTICATION / AUTO LOGIN
// =====================================

auth.onAuthStateChanged(async user => {
  currentUser = user;

  if (user) {
    try {
      const ref = db.collection("users").doc(user.uid);
      const snap = await ref.get();

      if (!snap.exists) {
        await ref.set({
          username: user.email
            ? user.email.split("@")[0]
            : "User",
          email: user.email || "",
          bio: "",
          photoURL: "",
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      }

      startPresence(user.uid);

      // Existing account goes directly to Chats.
      go("chats");

    } catch (e) {
      alert("Account error: " + e.message);
    }

  } else {
    if (unsubscribeMessages) unsubscribeMessages();

    unsubscribeMessages = null;
    stopChatPresence();

    selectedUser = null;
    currentChat = null;

    go("login");
  }
});

// =====================================
// USERS LIST
// =====================================

async function loadUsers() {
  if (!currentUser) return;

  const box = document.getElementById("usersList");
  box.textContent = "Loading users...";

  try {
    const blockedSnap = await db.collection("users")
      .doc(currentUser.uid)
      .collection("blocked")
      .get();

    const blockedIds = blockedSnap.docs.map(d => d.id);

    const snap = await db.collection("users").get();

    box.innerHTML = "";

    for (const doc of snap.docs) {
      if (
        doc.id === currentUser.uid ||
        blockedIds.includes(doc.id)
      ) continue;

      const u = doc.data();
      const status = await getPresence(doc.id);

      const div = document.createElement("div");
      div.className = "card userrow";

      const img = document.createElement("img");
      img.className = "avatar";
      img.src = u.photoURL || placeholder;

      const info = document.createElement("div");
      info.className = "userInfo";

      const name = document.createElement("b");
      name.textContent = u.username || "User";

      const presence = document.createElement("div");
      presence.className = "presence";
      presence.innerHTML = presenceText(status);

      info.append(name, presence);

      const btn = document.createElement("button");
      btn.textContent = "Chat";

      btn.onclick = e => {
        e.stopPropagation();
        selectedUser = { ...u, id: doc.id };
        openChat();
      };

      div.append(img, info, btn);

      div.onclick = () => {
        selectedUser = { ...u, id: doc.id };
        showUserProfile();
      };

      box.appendChild(div);
    }

    if (!box.children.length) {
      box.textContent = "No other users found.";
    }

  } catch (e) {
    box.textContent = "Users error: " + e.message;
  }
}

// =====================================
// OTHER USER PROFILE
// =====================================

async function showUserProfile() {
  if (!selectedUser) return;

  document.getElementById("viewPic").src =
    selectedUser.photoURL || placeholder;

  document.getElementById("viewName").textContent =
    selectedUser.username || "User";

  document.getElementById("viewBio").textContent =
    selectedUser.bio || "No bio yet";

  const status = await getPresence(selectedUser.id);

  document.getElementById("viewPresence").innerHTML =
    presenceText(status);

  go("userProfile");
}

// =====================================
// BLOCK AND REPORT
// =====================================

async function userOptions() {
  if (!selectedUser || !currentUser) return;

  const choice = prompt("1 = Block User\n2 = Report User");

  if (choice === "1") {
    if (!confirm("Block this user?")) return;

    try {
      await db.collection("users")
        .doc(currentUser.uid)
        .collection("blocked")
        .doc(selectedUser.id)
        .set({
          blockedAt: firebase.firestore.FieldValue.serverTimestamp()
        });

      alert("User blocked successfully.");
      go("users");

    } catch (e) {
      alert("Block error: " + e.message);
    }

  } else if (choice === "2") {
    const reason = prompt("Write the reason for reporting:");

    if (!reason || !reason.trim()) return;

    try {
      await db.collection("reports").add({
        reporterId: currentUser.uid,
        reportedUserId: selectedUser.id,
        reason: reason.trim(),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      alert("Report submitted successfully.");

    } catch (e) {
      alert("Report error: " + e.message);
    }
  }
}

// =====================================
// MY PROFILE
// =====================================

async function showProfile() {
  if (!currentUser) return;

  try {
    const snap = await db.collection("users")
      .doc(currentUser.uid).get();

    const u = snap.data() || {};

    document.getElementById("myName").textContent =
      u.username || "";

    document.getElementById("myBio").textContent =
      u.bio || "";

    document.getElementById("myEmail").textContent =
      u.email || "";

    document.getElementById("myPic").src =
      u.photoURL || placeholder;

  } catch (e) {
    alert("Profile error: " + e.message);
  }
}

// =====================================
// EDIT PROFILE
// =====================================

async function loadEdit() {
  if (!currentUser) return;

  try {
    const snap = await db.collection("users")
      .doc(currentUser.uid).get();

    const u = snap.data() || {};

    document.getElementById("editName").value =
      u.username || "";

    document.getElementById("editBio").value =
      u.bio || "";

    selectedPic = u.photoURL || "";

    document.getElementById("editPic").src =
      selectedPic || placeholder;

  } catch (e) {
    alert("Edit profile error: " + e.message);
  }
}

// Compress selected profile photo before saving it.
document.getElementById("picFile").addEventListener("change", e => {
  const file = e.target.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select an image.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const image = new Image();

    image.onload = () => {
      const canvas = document.createElement("canvas");
      const maxSize = 320;

      let width = image.width;
      let height = image.height;

      if (width > height && width > maxSize) {
        height = Math.round(height * maxSize / width);
        width = maxSize;
      } else if (height > maxSize) {
        width = Math.round(width * maxSize / height);
        height = maxSize;
      }

      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, width, height);

      selectedPic = canvas.toDataURL("image/jpeg", 0.65);
      document.getElementById("editPic").src = selectedPic;
    };

    image.onerror = () => alert("Could not open this image.");
    image.src = reader.result;
  };

  reader.onerror = () => alert("Could not read this image.");
  reader.readAsDataURL(file);
});

async function saveProfile() {
  if (!currentUser) return;

  const username = document.getElementById("editName").value.trim();
  const bio = document.getElementById("editBio").value.trim();

  if (!username) {
    alert("Username cannot be empty.");
    return;
  }

  try {
    await db.collection("users").doc(currentUser.uid).update({
      username: username,
      bio: bio,
      photoURL: selectedPic
    });

    alert("Profile saved.");
    go("profile");

  } catch (e) {
    alert("Save profile error: " + e.message);
  }
}

// =====================================
// PRIVATE CHAT
// =====================================

function makeChatId(a, b) {
  return [a, b].sort().join("_");
}

async function openChat() {
  if (!selectedUser || !currentUser) return;

  currentChat = makeChatId(currentUser.uid, selectedUser.id);

  document.getElementById("chatName").childNodes[0].textContent =
    (selectedUser.username || "Chat") + " ";

  document.getElementById("messages").innerHTML = "";

  go("chat");
  watchChatPresence(selectedUser.id);

  const chatRef = db.collection("chats").doc(currentChat);
  const messagesRef = chatRef.collection("messages");

  try {
    await chatRef.set({
      participants: [currentUser.uid, selectedUser.id].sort()
    }, { merge: true });

    if (unsubscribeMessages) unsubscribeMessages();

    unsubscribeMessages = messagesRef
      .orderBy("createdAt")
      .onSnapshot(
        snap => {
          const box = document.getElementById("messages");
          box.innerHTML = "";

          snap.forEach(doc => {
            const m = doc.data();

            const div = document.createElement("div");
            div.className = "msg " +
              (m.senderId === currentUser.uid ? "mine" : "");

            const messageText = document.createElement("div");
            messageText.textContent = m.text || "";

            const time = document.createElement("div");
            time.className = "msgTime";
            time.textContent = formatTime(m.createdAt);

            div.append(messageText, time);
            box.appendChild(div);
          });

          box.scrollTop = box.scrollHeight;
        },
        e => alert("Chat error: " + e.message)
      );

  } catch (e) {
    alert("Chat error: " + e.message);
  }
}

// =====================================
// SEND MESSAGE
// =====================================

async function sendMessage() {
  const input = document.getElementById("messageInput");
  const value = input.value.trim();

  if (!value || !currentChat || !currentUser) return;

  if (value.length > 1000) {
    alert("Message is too long. Maximum 1000 characters.");
    return;
  }

  try {
    await db.collection("chats")
      .doc(currentChat)
      .collection("messages")
      .add({
        text: value,
        senderId: currentUser.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

    input.value = "";

  } catch (e) {
    alert("Send error: " + e.message);
  }
}

// =====================================
// CHAT LIST
// =====================================

async function loadChatsInto(boxId) {
  if (!currentUser) return;

  const box = document.getElementById(boxId);
  box.innerHTML = "Loading chats...";

  try {
    const snap = await db.collection("chats")
      .where("participants", "array-contains", currentUser.uid)
      .get();

    const entries = [];

    for (const chatDoc of snap.docs) {
      const participants = chatDoc.data().participants || [];

      const otherUid = participants.find(
        id => id !== currentUser.uid
      );

      if (!otherUid) continue;

      const blocked = await db.collection("users")
        .doc(currentUser.uid)
        .collection("blocked")
        .doc(otherUid).get();

      if (blocked.exists) continue;

      const latestSnap = await chatDoc.ref
        .collection("messages")
        .orderBy("createdAt", "desc")
        .limit(1).get();

      if (latestSnap.empty) continue;

      const latest = latestSnap.docs[0].data();

      const userSnap = await db.collection("users")
        .doc(otherUid).get();

      if (!userSnap.exists) continue;

      const userData = userSnap.data();
      const status = await getPresence(otherUid);

      const timeValue = latest.createdAt &&
        latest.createdAt.toMillis
        ? latest.createdAt.toMillis()
        : 0;

      entries.push({
        uid: otherUid,
        user: userData,
        status: status,
        lastMessage: latest.text || "Message",
        sortTime: timeValue
      });
    }

    entries.sort((a, b) => b.sortTime - a.sortTime);

    box.innerHTML = "";

    for (const item of entries) {
      const div = document.createElement("div");
      div.className = "card userrow";

      const img = document.createElement("img");
      img.className = "avatar";
      img.src = item.user.photoURL || placeholder;

      const info = document.createElement("div");
      info.className = "userInfo";

      const name = document.createElement("b");
      name.textContent = item.user.username || "User";

      const message = document.createElement("div");
      message.className = "lastMessage";
      message.textContent = item.lastMessage;

      const presence = document.createElement("div");
      presence.className = "presence";
      presence.innerHTML = presenceText(item.status);

      info.append(name, message, presence);
      div.append(img, info);

      div.onclick = () => {
        selectedUser = {
          ...item.user,
          id: item.uid
        };

        openChat();
      };

      box.appendChild(div);
    }

    if (!box.children.length) {
      box.textContent = "No chats yet.";
    }

  } catch (e) {
    box.textContent = "Chats error: " + e.message;
  }
}

function loadChats() {
  loadChatsInto("chatList");
}

function loadRecentChats() {
  loadChatsInto("
