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

function el(id) {
  return document.getElementById(id);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

// ===== PAGE NAVIGATION =====

function go(page) {
  document.querySelectorAll(".page").forEach(p => {
    p.classList.remove("active");
  });

  const target = el(page);
  if (target) target.classList.add("active");

  if (page === "profile") {
    showProfile();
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
        email,
        password
      );

    await result.user.updateProfile({
      displayName: name
    });

  } catch (error) {
    alert("Error: " + error.message);
  }
}

// ===== FORGOT PASSWORD =====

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
    const name = data.name || currentUser.displayName || "";
    const bio = data.bio || "";
    const photo = data.photoURL || KAI_CHAT_LOGO;

    box.innerHTML = `
      <div style="text-align:center;padding:15px;">

        ${photo ? `
          <img id="profilePhotoPreview"
            src="${escapeHTML(photo)}"
            style="width:110px;height:110px;border-radius:50%;object-fit:cover;">
        ` : `
          <img id="profilePhotoPreview"
            style="display:none;width:110px;height:110px;border-radius:50%;object-fit:cover;">
        `}

        <input id="editProfileName" type="text"
          placeholder="Your name"
          value="${escapeHTML(name)}">

        <textarea id="editProfileBio"
          placeholder="Your bio">${escapeHTML(bio)}</textarea>

        <input id="profilePhotoFile" type="file"
          accept="image/png,image/jpeg,image/webp">

        <button id="saveProfileBtn" onclick="saveProfile()">
          Save Profile
        </button>

        <p id="profileStatus"></p>
      </div>
    `;

    el("profilePhotoFile").onchange = function() {
      const file = this.files[0];
      if (!file) return;

      const reader = new FileReader();

      reader.onload = event => {
        el("profilePhotoPreview").src = event.target.result;
        el("profilePhotoPreview").style.display = "inline-block";

        el("profileStatus").textContent =
          "Photo selected. Save Profile dabao.";
      };

      reader.readAsDataURL(file);
    };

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
  const status = el("profileStatus");
  const file = el("profilePhotoFile").files[0];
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
        {
          method: "POST",
          body: form
        }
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
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    await currentUser.updateProfile({
      displayName: name
    });

    status.textContent = "Profile saved successfully.";

  } catch (error) {
    status.textContent = "Error: " + error.message;
  } finally {
    button.disabled = false;
  }
}

// ===== AUTH STATE =====

auth.onAuthStateChanged(user => {
  currentUser = user;

  el("appHeader").style.display = user ? "block" : "none";

  el("bottomNav").classList.toggle("hidden", !user);

  go(user ? "home" : "login");
});

// ===== GLOBAL FUNCTIONS =====

window.kaiLogin = kaiLogin;
window.createAccount = createAccount;
window.resetPassword = resetPassword;
window.logout = logout;
window.go = go;
window.showProfile = showProfile;
window.saveProfile = saveProfile;
