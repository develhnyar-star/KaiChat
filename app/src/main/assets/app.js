
const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605884",
  appId: "1:137479605884:web:71eb51cadca146aed283f9"
};

const $ = id => document.getElementById(id);

const chatBox = $("chat-box");
const msgInput = $("msg-input");
const statusEl = $("status");
const logout = $("logout");
const accountPanel = $("account-panel");
const passwordInput = $("password");

function showError(error) {
  statusEl.textContent = "Error: " + error.message;
  accountPanel.classList.remove("hidden");
}

try {
  if (!window.firebase) {
    throw new Error("Firebase scripts did not load.");
  }

  firebase.initializeApp(firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();

  // Show / Hide Password
  $("toggle-password").onclick = () => {
    const showing = passwordInput.type === "text";
    passwordInput.type = showing ? "password" : "text";

    $("toggle-password").setAttribute(
      "aria-label",
      showing ? "Show password" : "Hide password"
    );
  };

  // Create Account
  $("signup").onclick = async () => {
    const email = $("email").value.trim();
    const password = passwordInput.value;

    try {
      if (!email || !password) {
        throw new Error("Enter email and password.");
      }

      await auth.createUserWithEmailAndPassword(email, password);

      passwordInput.value = "";
      alert("Account Created!\nYour KaiChat account has been created successfully.");

    } catch (error) {
      showError(error);
    }
  };

  // Login
  $("login").onclick = async () => {
    try {
      await auth.signInWithEmailAndPassword(
        $("email").value.trim(),
        passwordInput.value
      );

      passwordInput.value = "";
    } catch (error) {
      showError(error);
    }
  };

  // Forgot Password
  $("forgot-password").onclick = async () => {
    const email = $("email").value.trim();

    if (!email) {
      statusEl.textContent = "Please enter your email first.";
      return;
    }

    try {
      await auth.sendPasswordResetEmail(email);
      statusEl.textContent = "Password reset link sent to your email.";
      alert("Password reset link sent!");
    } catch (error) {
      showError(error);
    }
  };

  // Logout
  logout.onclick = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      showError(error);
    }
  };

  let unsubscribe = null;

  // Automatic login session
  auth.onAuthStateChanged(user => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    chatBox.innerHTML = "";

    accountPanel.classList.toggle("hidden", !!user);
    logout.classList.toggle("hidden", !user);
    msgInput.disabled = !user;
    $("send-button").disabled = !user;

    if (!user) {
      statusEl.textContent = "Please login to chat.";
      return;
    }

    statusEl.textContent = "Logged in: " + user.email;

    unsubscribe = db.collection("messages")
      .orderBy("createdAt", "asc")
      .limit(100)
      .onSnapshot(snapshot => {
        chatBox.innerHTML = "";

        snapshot.forEach(doc => {
          const data = doc.data();
          const div = document.createElement("div");

          div.className = "msg " +
            (data.uid === user.uid ? "sent" : "received");

          div.textContent = data.text;
          chatBox.appendChild(div);
        });

        chatBox.scrollTop = chatBox.scrollHeight;
      }, showError);
  });

  // Send Message
  async function sendMessage() {
    const user = auth.currentUser;
    const message = msgInput.value.trim();

    if (!user || !message) return;

    try {
      await db.collection("messages").add({
        text: message,
        uid: user.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      msgInput.value = "";
    } catch (error) {
      showError(error);
    }
  }

  $("send-button").onclick = sendMessage;
  $("softkey-center").onclick = sendMessage;

  $("softkey-left").onclick = () => {
    msgInput.value = "";
  };

  msgInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendMessage();
    }
  });

} catch (error) {
  showError(error);
}
