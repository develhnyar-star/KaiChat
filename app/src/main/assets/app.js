console.log("KaiChat JS Loaded");const firebaseConfig = {
  apiKey: "AIzaSyDYahNtOgBPrbjwV9HnuQ701S8pR6aP_hw",
  authDomain: "kaichat-bcf0b.firebaseapp.com",
  projectId: "kaichat-bcf0b",
  storageBucket: "kaichat-bcf0b.firebasestorage.app",
  messagingSenderId: "137479605884",
  appId: "1:137479605884:web:71eb51cadca146aed283f9"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();

const chatBox = document.getElementById("chat-box");
const msgInput = document.getElementById("msg-input");

const loginBox = document.createElement("div");
loginBox.innerHTML = `
  <h3>KaiChat Account</h3>
  <input id="email" type="email" placeholder="Email">
  <input id="password" type="password" placeholder="Password">
  <button id="signup">Create Account</button>
  <button id="login">Login</button>
  <button id="logout">Logout</button>
  <p id="status"></p>
`;

document.body.insertBefore(loginBox, document.body.firstChild);

const status = document.getElementById("status");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

document.getElementById("signup").onclick = async () => {
  try {
    await auth.createUserWithEmailAndPassword(
      emailInput.value.trim(),
      passwordInput.value
    );
    status.textContent = "Account created!";
  } catch (e) {
    status.textContent = e.message;
  }
};

document.getElementById("login").onclick = async () => {
  try {
    await auth.signInWithEmailAndPassword(
      emailInput.value.trim(),
      passwordInput.value
    );
    status.textContent = "Login successful!";
  } catch (e) {
    status.textContent = e.message;
  }
};

document.getElementById("logout").onclick = () => auth.signOut();

function addMessage(text, type) {
  const div = document.createElement("div");
  div.className = "msg " + type;
  div.textContent = text;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

let unsubscribe = null;

auth.onAuthStateChanged(user => {
  if (unsubscribe) unsubscribe();

  chatBox.innerHTML = "";

  if (!user) {
    status.textContent = "Please login to chat.";
    return;
  }

  status.textContent = "Logged in!";

  unsubscribe = db.collection("messages")
    .orderBy("createdAt", "asc")
    .limit(100)
    .onSnapshot(snapshot => {
      chatBox.innerHTML = "";

      snapshot.forEach(doc => {
        const data = doc.data();
        addMessage(
          data.text,
          data.uid === user.uid ? "sent" : "received"
        );
      });
    }, error => {
      status.textContent = error.message;
    });
});

async function sendMessage() {
  const user = auth.currentUser;
  const messageText = msgInput.value.trim();

  if (!user || !messageText) return;

  try {
    await db.collection("messages").add({
      text: messageText,
      uid: user.uid,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    msgInput.value = "";
  } catch (e) {
    status.textContent = e.message;
  }
}

document.getElementById("send-button")
  .addEventListener("click", sendMessage);

document.getElementById("softkey-center")
  .addEventListener("click", sendMessage);

document.getElementById("softkey-left")
  .addEventListener("click", () => {
    msgInput.value = "";
  });

msgInput.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    sendMessage();
  }
});
