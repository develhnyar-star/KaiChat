
// KaiChat — Basic Working Version + Profile Update

const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605884",
  appId: "1:137479605884:web:71eb51cadca146aed283f9"
};

const el = id => document.getElementById(id);

let auth = null;
let db = null;
let currentUser = null;
let currentChat = null;
let unsubscribeMessages = null;
let selectedProfilePhoto = "";

function showError(message) {
  alert(message);
}

function go(page) {
  const target = el(page);
  if (!target) return;

  if (!currentUser && page !== "login" && page !== "signup") {
    return;
  }

  document.querySelectorAll(".page").forEach(p => {
    p.classList.remove("active");
    p.style.display = "none";
  });

  target.classList.add("active");
  target.style.display = "block";

  const privatePage = ["login", "signup", "chat"].includes(page);

  if (el("appHeader")) {
    el("appHeader").style.display =
      currentUser && !privatePage ? "flex" : "none";
  }

  if (el("bottomNav")) {
    el("bottomNav").classList.toggle(
      "hidden", !currentUser || privatePage
    );
    el("bottomNav").style.display =
      currentUser && !privatePage ? "flex" : "none";
  }

  if (page !== "chat") {
    if (unsubscribeMessages) unsubscribeMessages();
    unsubscribeMessages = null;
    currentChat = null;
  }

  if (page === "users") loadUsers();
  if (page === "chats") loadChats("chatList");
  if (page === "home") loadChats("recentChats");
  if (page === "profile") showProfile();

  if (page === "reels" && el("reelsFeed")) {
    el("reelsFeed").textContent =
      "Reels are not available in this basic version.";
  }
}

async function createAccount() {
  if (!auth || !db) return;

  const name = el("signupName").value.trim();
  const email = el("signupEmail").value.trim();
  const password = el("signupPassword").value;

  if (!name || !email || !password) {
    showError("Fill all fields.");
    return;
  }

  if (password.length < 6) {
    showError("Password must have at least 6 characters.");
    return;
  }

  try {
    const result = await auth.createUserWithEmailAndPassword(
      email, password
    );

    await result.user.updateProfile({ displayName: name });

    await db.collection("users").doc(result.user.uid).set({
      username: name,
      bio: "",
      photoURL: "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    showError("Account created.");
  } catch (e) {
    showError("Signup error: " + e.message);
  }
}

async function kaiLogin() {
  if (!auth) {
    showError("Firebase not connected.");
    return;
  }

  const email = el("loginEmail").value.trim();
  const password = el("loginPassword").value;

  if (!email || !password) {
    showError("Enter email and password.");
    return;
  }

  try {
    await auth.signInWithEmailAndPassword(email, password);
  } catch (e) {
    showError("Login error: " + e.message);
  }
}

async function resetPassword() {
  if (!auth) return;

  const email = el("loginEmail").value.trim();

  if (!email) {
    showError("Enter your email first.");
    return;
  }

  try {
    await auth.sendPasswordResetEmail(email);
    showError("Password reset email sent.");
  } catch (e) {
    showError("Reset error: " + e.message);
  }
}

async function logout() {
  if (!auth) return;

  try {
    await auth.signOut();
    selectedProfilePhoto = "";
  } catch (e) {
    showError("Logout error: " + e.message);
  }
}

function makeChatId(a, b) {
  return [a, b].sort().join("_");
}

async function loadUsers() {
  const box = el("usersList");
  if (!box || !currentUser) return;

  box.textContent = "Loading users...";

  try {
    const snap = await db.collection("users").get();
    box.textContent = "";

    snap.forEach(doc => {
      if (doc.id === currentUser.uid) return;

      const user = doc.data();
      const row = document.createElement("div");
      row.className = "card userrow";

      const name = document.createElement("span");
      name.textContent = user.username || "User";

      const button = document.createElement("button");
      button.textContent = "Chat";
      button.onclick = () => openChat(doc.id, user);

      row.append(name, button);
      box.appendChild(row);
    });

    if (!box.children.length) {
      box.textContent = "No other users found.";
    }
  } catch (e) {
    box.textContent = "Users error: " + e.message;
  }
}

async function openChat(uid, user) {
  if (!currentUser) return;

  const myUid = currentUser.uid;
  const chatId = makeChatId(myUid, uid);

  go("chat");
  currentChat = chatId;

  if (el("chatName")) {
    el("chatName").textContent = user.username || "Chat";
  }

  const box = el("messages");
  if (box) box.textContent = "Loading...";

  const ref = db.collection("chats").doc(chatId);

  try {
    await ref.set({
      participants: [myUid, uid].sort()
    }, { merge: true });

    if (currentChat !== chatId) return;

    unsubscribeMessages = ref.collection("messages")
      .orderBy("createdAt")
      .onSnapshot(snap => {
        if (!box) return;
        box.textContent = "";

        snap.forEach(doc => {
          const msg = doc.data();
          const item = document.createElement("div");

          item.className = msg.senderId === myUid
            ? "msg mine" : "msg";

          item.textContent = msg.text || "";
          box.appendChild(item);
        });

        box.scrollTop = box.scrollHeight;
      }, e => showError("Chat error: " + e.message));

  } catch (e) {
    showError("Chat error: " + e.message);
  }
}

async function sendMessage() {
  const input = el("messageInput");
  if (!input || !currentUser || !currentChat) return;

  const messageText = input.value.trim();
  if (!messageText) return;

  if (messageText.length > 1000) {
    showError("Maximum 1000 characters.");
    return;
  }

  try {
    await db.collection("chats")
      .doc(currentChat)
      .collection("messages")
      .add({
        text: messageText,
        senderId: currentUser.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

    input.value = "";
  } catch (e) {
    showError("Send error: " + e.message);
  }
}

async function loadChats(boxId) {
  const box = el(boxId);
  if (!box || !currentUser) return;

  box.textContent = "Loading chats...";

  try {
    const snap = await db.collection("chats")
      .where("participants", "array-contains", currentUser.uid)
      .get();

    box.textContent = "";

    for (const doc of snap.docs) {
      const uid = (doc.data().participants || [])
        .find(id => id !== currentUser.uid);

      if (!uid) continue;

      const userDoc = await db.collection("users").doc(uid).get();
      const user = userDoc.data() || {};

      const button = document.createElement("button");
      button.textContent = user.username || "Open chat";
      button.onclick = () => openChat(uid, user);
      box.appendChild(button);
    }

    if (!box.children.length) {
      box.textContent = "No chats yet. Open Users to start.";
    }
  } catch (e) {
    box.textContent = "Chats error: " + e.message;
  }
}

// PROFILE UPDATE

async function showProfile() {
  const box = el("profileContent");
  if (!box || !currentUser || !db) return;

  box.textContent = "Loading profile...";

  try {
    const doc = await db.collection("users")
      .doc(currentUser.uid).get();

    const user = doc.data() || {};
    box.textContent = "";
    selectedProfilePhoto = "";

    const heading = document.createElement("h3");
    heading.textContent = "Edit Your Profile";

    const photo = document.createElement("img");
    photo.id = "profilePhotoPreview";
    photo.alt = "Profile picture";
    photo.style.width = "110px";
    photo.style.height = "110px";
    photo.style.borderRadius = "50%";
    photo.style.objectFit = "cover";
    photo.style.display = "block";
    photo.style.margin = "12px auto";

    photo.src = currentUser.photoURL || "";

    const photoInput = document.createElement("input");
    photoInput.type = "file";
    photoInput.accept = "image/*";

    photoInput.onchange = () => {
      const file = photoInput.files[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        showError("Please select an image.");
        photoInput.value = "";
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        showError("Image must be smaller than 5 MB.");
        photoInput.value = "";
        return;
      }

      const reader = new FileReader();

      reader.onload = () => {
        selectedProfilePhoto = reader.result;
        photo.src = selectedProfilePhoto;
      };

      reader.onerror = () => showError("Could not read image.");
      reader.readAsDataURL(file);
    };

    const nameLabel = document.createElement("p");
    nameLabel.textContent = "Your Name";

    const nameInput = document.createElement("input");
    nameInput.id = "editProfileName";
    nameInput.type = "text";
    nameInput.maxLength = 40;
    nameInput.placeholder = "Enter your name";
    nameInput.value = user.username || currentUser.displayName || "";

    const bioLabel = document.createElement("p");
    bioLabel.textContent = "Your Bio";

    const bioInput = document.createElement("textarea");
    bioInput.id = "editProfileBio";
    bioInput.maxLength = 160;
    bioInput.placeholder = "Write something about yourself";
    bioInput.value = user.bio || "";
    bioInput.rows = 4;

    const saveButton = document.createElement("button");
    saveButton.textContent = "Save Profile";
    saveButton.onclick = saveProfile;

    const status = document.createElement("p");
    status.id = "profileStatus";

    box.append(
      heading,
      photo,
      photoInput,
      nameLabel,
      nameInput,
      bioLabel,
      bioInput,
      saveButton,
      status
    );

  } catch (e) {
    box.textContent = "Profile error: " + e.message;
  }
}

async function saveProfile() {
  if (!currentUser || !db) return;

  const nameInput = el("editProfileName");
  const bioInput = el("editProfileBio");
  const status = el("profileStatus");

  if (!nameInput || !bioInput) return;

  const name = nameInput.value.trim();
  const bio = bioInput.value.trim();

  if (!name) {
    showError("Please enter your name.");
    return;
  }

  if (name.length > 40 || bio.length > 160) {
    showError("Name or bio is too long.");
    return;
  }

  if (status) status.textContent = "Saving...";

  try {
    await db.collection("users").doc(currentUser.uid).set({
      username: name,
      bio: bio,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await currentUser.updateProfile({
      displayName: name
    });

    if (status) {
      status.textContent = "Profile saved successfully!";
    }

  } catch (e) {
    if (status) status.textContent = "Save error: " + e.message;
    showError("Profile save error: " + e.message);
  }
}

function uploadReel() {
  showError("Reels are not available in this basic version.");
}

// Global functions used by HTML buttons
window.kaiLogin = kaiLogin;
window.createAccount = createAccount;
window.resetPassword = resetPassword;
window.logout = logout;
window.go = go;
window.sendMessage = sendMessage;
window.saveProfile = saveProfile;
window.uploadReel = uploadReel;

go("login");

try {
  if (typeof firebase === "undefined") {
    throw new Error("Firebase SDK did not load. Check internet.");
  }

  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }

  auth = firebase.auth();
  db = firebase.firestore();

  auth.onAuthStateChanged(user => {
    currentUser = user;

    if (user) {
      go("chats");
    } else {
      go("login");
    }
  }, e => showError("Auth error: " + e.message));

} catch (e) {
  showError("KaiChat startup error: " + e.message);
}
