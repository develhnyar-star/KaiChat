
const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605884",
  appId: "1:137479605884:web:71eb51cadca146aed283f9"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();

const chatBox = document.getElementById("chat-box");
const msgInput = document.getElementById("msg-input");
const sendButton = document.getElementById("send-button");

if (!chatBox || !msgInput || !sendButton) {
  console.error("KaiChat: Required HTML elements are missing.");
} else {

  const loginBox = document.createElement("div");
  loginBox.id = "login-box";

  loginBox.innerHTML = `
    <h3>KaiChat Account</h3>
    <input id="email" type="email" placeholder="Email">
    <input id="password" type="password" placeholder="Password">
    <button id="signup" type="button">Create Account</button>
    <button id="login" type="button">Login</button>
    <button id="logout" type="button">Logout</button>
    <p id="status">Connecting to Firebase...</p>
  `;

  document.body.insertBefore(loginBox, document.body.firstChild);

  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const status = document.getElementById("status");
  const signupButton = document.getElementById("signup");
  const loginButton = document.getElementById("login");
  const logoutButton = document.getElementById("logout");

  let unsubscribe = null;

  // Save user profile in Firestore
  async function saveUserProfile(user) {
    await db.collection("users").doc(user.uid).set({
      email: user.email || "",
      username: user.email
        ? user.email.split("@")[0]
        : "User",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  }

  // Create account
  signupButton.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      status.textContent = "Enter email and password.";
      return;
    }

    if (password.length < 6) {
      status.textContent = "Password must be at least 6 characters.";
      return;
    }

    try {
      await auth.createUserWithEmailAndPassword(email, password);
      status.textContent = "Account created successfully!";
    } catch (error) {
      status.textContent = error.message;
    }
  });

  // Login
  loginButton.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      status.textContent = "Enter email and password.";
      return;
    }

    try {
      await auth.signInWithEmailAndPassword(email, password);
      status.textContent = "Login successful!";
    } catch (error) {
      status.textContent = error.message;
    }
  });

  // Logout
  logoutButton.addEventListener("click", async () => {
    try {
      await auth.signOut();
      status.textContent = "Logged out.";
    } catch (error) {
      status.textContent = error.message;
    }
  });

  // Display messages
  function addMessage(text, type) {
    const div = document.createElement("div");
    div.className = "msg " + type;
    div.textContent = text;

    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  // Authentication state
  auth.onAuthStateChanged(async user => {

    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    chatBox.innerHTML = "";

    if (!user) {
      status.textContent = "Please login to chat.";
      logoutButton.style.display = "none";
      return;
    }

    try {
      // Automatically create/update profile
      await saveUserProfile(user);

      status.textContent = "Logged in: " + user.email;
      logoutButton.style.display = "inline-block";

      unsubscribe = db.collection("messages")
        .orderBy("createdAt", "asc")
        .limit(100)
        .onSnapshot(snapshot => {

          chatBox.innerHTML = "";

          snapshot.forEach(doc => {
            const data = doc.data();

            addMessage(
              data.text || "",
              data.uid === user.uid ? "sent" : "received"
            );
          });

        }, error => {
          status.textContent = "Chat error: " + error.message;
        });

    } catch (error) {
      status.textContent = "Profile error: " + error.message;
    }
  });

  // Send message
  async function sendMessage() {
    const user = auth.currentUser;
    const text = msgInput.value.trim();

    if (!user) {
      status.textContent = "Please login first.";
      return;
    }

    if (!text) return;

    try {
      await db.collection("messages").add({
        text: text,
        uid: user.uid,
        email: user.email || "",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      msgInput.value = "";

    } catch (error) {
      status.textContent = "Send error: " + error.message;
    }
  }

  sendButton.addEventListener("click", sendMessage);

  const centerKey = document.getElementById("softkey-center");
  const leftKey = document.getElementById("softkey-left");

  if (centerKey) {
    centerKey.addEventListener("click", sendMessage);
  }

  if (leftKey) {
    leftKey.addEventListener("click", () => {
      msgInput.value = "";
    });
  }

  msgInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendMessage();
    }
  });

}
