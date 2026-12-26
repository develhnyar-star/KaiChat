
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

function go(page) {
  if (!currentUser && !["login", "signup"].includes(page)) return;

  document.querySelectorAll(".page").forEach(p =>
    p.classList.remove("active")
  );

  document.getElementById(page).classList.add("active");

  document.getElementById("bottom").classList.toggle(
    "hidden",
    !currentUser ||
    ["login", "signup", "chat", "userProfile"].includes(page)
  );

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
    console.error(e);
    return null;
  }
}

// ONLINE / OFFLINE SYSTEM

function startPresence(uid) {
  presenceRef = rtdb.ref("status/" + uid);
  connectionRef = rtdb.ref(".info/connected");

  connectionHandler = snap => {
    if (snap.val() !== true) return;

    const offlineData = {
      isOnline: false,
      lastSeen: firebase.database.ServerValue.TIMESTAMP
    };

    presenceRef.onDisconnect().set(offlineData).then(() => {
      presenceRef.set({
        isOnline: true,
        lastSeen: firebase.database.ServerValue.TIMESTAMP
      });
    }).catch(console.error);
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

// ACCOUNT SYSTEM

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
      email, password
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
    alert(e.message);
  }
}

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
    alert(e.message);
  }
}

async function logout() {
  await stopPresence();

  try {
    await auth.signOut();
  } catch (e) {
    alert(e.message);
  }
}

// AUTHENTICATION

auth.onAuthStateChanged(async user => {
  currentUser = user;

  if (user) {
    try {
      const ref = db.collection("users").doc(user.uid);
      const snap = await ref.get();

      if (!snap.exists) {
        await ref.set({
          username: user.email ? user.email.split("@")[0] : "User",
          email: user.email || "",
          bio: "",
          photoURL: ""
        });
      }

      startPresence(user.uid);
      go("home");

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

// USERS LIST

async function loadUsers() {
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
    box.textContent = e.message;
  }
}

// USER PROFILE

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
      alert(e.message);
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
      alert(e.message);
    }
  }
}

// MY PROFILE

async function showProfile() {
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
    alert(e.message);
  }
}

async function loadEdit() {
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
    alert(e.message);
  }
}

document.getElementById("picFile").addEventListener("change", e => {
  const file = e.target.files[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    selectedPic = reader.result;
    document.getElementById("editPic").src = selectedPic;
  };

  reader.readAsDataURL(file);
});

async function saveProfile() {
  try {
    await db.collection("users").doc(currentUser.uid).update({
      username: document.getElementById("editName").value.trim(),
      bio: document.getElementById("editBio").value.trim()
    });

    alert("Profile saved.");
    go("profile");

  } catch (e) {
    alert(e.message);
  }
}

// PRIVATE CHAT SYSTEM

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

  const ref = chatRef.collection("messages");

  try {
    await chatRef.set({
      participants: [currentUser.uid, selectedUser.id].sort()
    }, { merge: true });

    if (unsubscribeMessages) unsubscribeMessages();

    unsubscribeMessages = ref.orderBy("createdAt").onSnapshot(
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

async function sendMessage() {
  const input = document.getElementById("messageInput");
  const value = input.value.trim();

  if (!value || !currentChat || !currentUser) return;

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

// CHAT LIST

async function loadChatsInto(boxId) {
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
        status,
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
    box.textContent = e.message;
  }
}

function loadChats() {
  loadChatsInto("chatList");
}

function loadRecentChats() {
  loadChatsInto("recentChats");
}
