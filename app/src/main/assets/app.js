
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

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;
let activeChatId = null;
let stopMessages = null;
let stopChats = null;
let chatsCache = [];
let renderVersion = 0;
let chatVersion = 0;

function el(id) {
  return document.getElementById(id);
}

// ===== MESSAGE TIME =====

function formatMessageTime(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "Sending...";
  }

  return timestamp.toDate().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  });
}

// ===== MESSAGE DATE =====

function formatMessageDate(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "";
  }

  const date = timestamp.toDate();
  const today = new Date();
  const yesterday = new Date();

  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return "Today";
  }

  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

// ===== DATE SEPARATOR =====

function makeDateSeparator(dateText) {
  const separator = document.createElement("div");

  separator.style.cssText =
    "text-align:center;margin:16px 0;" +
    "font-size:12px;color:#888;";

  const label = document.createElement("span");

  label.style.cssText =
    "display:inline-block;padding:5px 14px;" +
    "border-radius:20px;background:#777;" +
    "color:white;";

  label.textContent = dateText;
  separator.appendChild(label);

  return separator;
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

  if (page === "users") loadUsers();
  if (page === "profile") showProfile();
  if (page === "chats" || page === "home") renderChats();
}

// ===== PROFILE AVATAR =====

function makeAvatar(name, photoURL, size = 48) {
  const avatar = document.createElement("div");

  avatar.style.cssText =
    `width:${size}px;height:${size}px;` +
    "border-radius:50%;overflow:hidden;" +
    "flex-shrink:0;background:#075eaa;" +
    "color:white;display:flex;align-items:center;" +
    "justify-content:center;font-size:20px;";

  avatar.textContent =
    (name || "U").charAt(0).toUpperCase();

  if (photoURL) {
    const photo = document.createElement("img");

    photo.alt = (name || "User") + " profile picture";

    photo.style.cssText =
      "width:100%;height:100%;object-fit:cover;";

    photo.onload = () => {
      avatar.replaceChildren(photo);
    };

    photo.src = photoURL;
  }

  return avatar;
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
      .doc(result.user.uid).set({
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

  const uid = currentUser.uid;
  box.textContent = "Loading profile...";

  try {
    const doc = await db.collection("users")
      .doc(uid).get();

    if (currentUser?.uid !== uid) return;

    const data = doc.exists ? doc.data() : {};
    box.innerHTML = "";

    const photo = document.createElement("img");
    photo.id = "profilePhotoPreview";

    photo.style.cssText =
      "width:110px;height:110px;" +
      "border-radius:50%;object-fit:cover;";

    if (data.photoURL) {
      photo.src = data.photoURL;
    } else {
      photo.style.display = "none";
    }

    const name = document.createElement("input");
    name.id = "editProfileName";
    name.placeholder = "Your name";
    name.value = data.name ||
      currentUser.displayName || "";

    const bio = document.createElement("textarea");
    bio.id = "editProfileBio";
    bio.placeholder = "Your bio";
    bio.value = data.bio || "";

    const file = document.createElement("input");
    file.id = "profilePhotoFile";
    file.type = "file";
    file.accept = "image/png,image/jpeg,image/webp";

    file.onchange = function() {
      const selected = file.files[0];
      if (!selected) return;

      const reader = new FileReader();

      reader.onload = function(e) {
        photo.src = e.target.result;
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
        throw new Error(
          result.error?.message || "Photo upload failed."
        );
      }

      profile.photoURL = result.secure_url;
    }

    if (currentUser?.uid !== uid) return;

    await db.collection("users").doc(uid).set({
      ...profile,
      updatedAt:
        firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await user.updateProfile({ displayName: name });

    status.textContent = "Profile saved successfully.";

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

  const uid = currentUser.uid;
  box.innerHTML = "";

  const heading = document.createElement("h3");
  heading.textContent = "Find People";

  const followersBtn = document.createElement("button");
  followersBtn.textContent = "My Followers";
  followersBtn.style.margin = "5px";
  followersBtn.onclick = () => showFollowList("followers");

  const followingBtn = document.createElement("button");
  followingBtn.textContent = "My Following";
  followingBtn.style.margin = "5px";
  followingBtn.onclick = () => showFollowList("following");

  const peopleBox = document.createElement("div");

  box.append(
    heading,
    followersBtn,
    followingBtn,
    peopleBox
  );

  peopleBox.textContent = "Loading users...";

  try {
    const snapshot = await db.collection("users").get();

    if (currentUser?.uid !== uid) return;

    peopleBox.innerHTML = "";
    let count = 0;

    for (const doc of snapshot.docs) {
      if (doc.id === uid) continue;

      const data = doc.data();
      const otherUid = doc.id;
      const name = data.name || "User";

      count++;

      const row = document.createElement("div");

      row.style.cssText =
        "display:flex;align-items:center;gap:8px;" +
        "width:100%;margin-bottom:10px;padding:10px;" +
        "border:1px solid #ddd;border-radius:10px;";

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
          .doc(uid)
          .collection("following")
          .doc(otherUid)
          .get();

        if (currentUser?.uid !== uid) return;

        followBtn.disabled = false;

        followBtn.textContent =
          followingDoc.exists ? "Following" : "Follow";

        followBtn.onclick = () =>
          toggleFollow(otherUid, followBtn);

      } catch (error) {
        followBtn.textContent = "Error";
        console.log(error.message);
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
    .doc(uid)
    .collection("following")
    .doc(otherUid);

  const followerRef = db.collection("users")
    .doc(otherUid)
    .collection("followers")
    .doc(uid);

  try {
    const existing = await followingRef.get();

    const batch = db.batch();

    if (existing.exists) {
      batch.delete(followingRef);
      batch.delete(followerRef);

      await batch.commit();
      button.textContent = "Follow";

    } else {
      batch.set(followingRef, {
        uid: otherUid,
        createdAt:
          firebase.firestore.FieldValue.serverTimestamp()
      });

      batch.set(followerRef, {
        uid: uid,
        createdAt:
          firebase.firestore.FieldValue.serverTimestamp()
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

  const box = el("usersList");
  if (!box) return;

  const uid = currentUser.uid;

  box.textContent = "Loading " + type + "...";

  try {
    const snapshot = await db.collection("users")
      .doc(uid)
      .collection(type)
      .get();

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
      empty.textContent =
        type === "followers"
          ? "Abhi koi follower nahi hai."
          : "Abhi aap kisi ko follow nahi kar rahe.";
      box.appendChild(empty);
      return;
    }

    for (const item of snapshot.docs) {
      const personUid = item.id;

      const userDoc = await db.collection("users")
        .doc(personUid)
        .get();

      if (currentUser?.uid !== uid) return;

      if (!userDoc.exists) continue;

      const data = userDoc.data();
      const name = data.name || "User";

      const row = document.createElement("div");

      row.style.cssText =
        "display:flex;align-items:center;gap:10px;" +
        "padding:10px;margin:8px 0;" +
        "border:1px solid #ddd;border-radius:10px;";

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
      participants: participants
    }, { merge: true });

    if (currentUser?.uid !== uid) return;

    openChat(chatId, otherName);

  } catch (error) {
    alert("Chat Error: " + error.message);
  }
}

// ===== OPEN CHAT + SENT / SEEN =====

async function openChat(chatId, name) {
  if (!currentUser) return;

  if (stopMessages) stopMessages();
  stopMessages = null;

  const uid = currentUser.uid;
  const version = ++chatVersion;

  activeChatId = chatId;

  el("chatName").textContent = name;
  el("chatPresence").textContent = "";
  el("messageInput").value = "";
  el("messages").textContent = "Loading messages...";

  go("chat");

  const profiles = {};

  try {
    const chatDoc = await db.collection("chats")
      .doc(chatId).get();

    const participants =
      chatDoc.data()?.participants || [];

    await Promise.all(participants.map(async id => {
      try {
        const doc = await db.collection("users")
          .doc(id).get();

        if (doc.exists) {
          profiles[id] = doc.data();
        }
      } catch (error) {
        console.log(error.message);
      }
    }));

  } catch (error) {
    console.log(error.message);
  }

  if (
    activeChatId !== chatId ||
    currentUser?.uid !== uid ||
    version !== chatVersion
  ) return;

  stopMessages = db.collection("chats")
    .doc(chatId)
    .collection("messages")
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
            seenBy:
              firebase.firestore.FieldValue.arrayUnion(uid)
          }).catch(error => {
            console.log("Seen Error:", error.message);
          });
        }

        const dateText =
          formatMessageDate(data.createdAt);

        if (dateText && dateText !== lastDate) {
          box.appendChild(makeDateSeparator(dateText));
          lastDate = dateText;
        }

        const profile = profiles[data.senderId] || {};

        const senderName = mine
          ? "You"
          : (profile.name || name || "User");

        const row = document.createElement("div");

        row.style.cssText =
          "display:flex;align-items:flex-end;" +
          "gap:8px;margin:10px 4px;";

        row.style.flexDirection =
          mine ? "row-reverse" : "row";

        const avatar = makeAvatar(
          senderName,
          profile.photoURL || "",
          36
        );

        const bubble = document.createElement("div");

        bubble.style.cssText =
          "padding:10px 14px;border-radius:14px;" +
          "color:white;overflow-wrap:anywhere;" +
          "max-width:75%;white-space:pre-wrap;";

        bubble.style.background =
          mine ? "#075eaa" : "#555";

        const label = document.createElement("div");

        label.style.cssText =
          "font-size:12px;opacity:0.85;" +
          "margin-bottom:4px;font-weight:bold;";

        label.textContent = senderName;

        const content = document.createElement("div");
        content.textContent = data.text || "";

        const time = document.createElement("div");

        time.style.cssText =
          "font-size:11px;opacity:0.75;" +
          "text-align:right;margin-top:4px;";

        time.textContent =
          formatMessageTime(data.createdAt);

        bubble.append(label, content, time);

        if (mine) {
          const status = document.createElement("div");

          const seen = (data.seenBy || [])
            .some(id => id !== uid);

          status.style.cssText =
            "font-size:11px;text-align:right;" +
            "margin-top:3px;";

          status.style.color =
            seen ? "#a5f3fc" : "#ffffff";

          status.textContent = seen
            ? "✓✓ Seen"
            : doc.metadata.hasPendingWrites
              ? "Sending..."
              : "✓ Sent";

          bubble.appendChild(status);
        }

        row.append(avatar, bubble);
        box.appendChild(row);
      });

      if (snapshot.empty) {
        box.textContent =
          "Abhi koi message nahi hai.";
      }

      box.scrollTop = box.scrollHeight;

    }, error => {
      if (activeChatId === chatId) {
        el("messages").textContent =
          "Error: " + error.message;
      }
    });
}

// ===== SEND MESSAGE =====

async function sendMessage() {
  if (!currentUser || !activeChatId) return;

  const input = el("messageInput");
  const text = input.value.trim();
  const chatId = activeChatId;
  const uid = currentUser.uid;

  if (!text) return;

  if (text.length > 1000) {
    alert
