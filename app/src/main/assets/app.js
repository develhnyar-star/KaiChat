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

function showError(error) {
  statusEl.textContent = "Error: " + error.message;
  $("account-panel").classList.remove("hidden");
}

try {
  if (!window.firebase) {
    throw new Error("Firebase scripts did not load.");
  }

  firebase.initializeApp(firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();

  $("signup").onclick = async () => {
    try {
      await auth.createUserWithEmailAndPassword(
        $("email").value.trim(),
        $("password").value
      );
      $("password").value = "";
    } catch (error) {
      showError(error);
    }
  };

  $("login").onclick = async () => {
    try {
      await auth.signInWithEmailAndPassword(
        $("email").value.trim(),
        $("password").value
      );
      $("password").value = "";
    } catch (error) {
      showError(error);
    }
  };

  logout.onclick = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      showError(error);
    }
  };

  let unsubscribe = null;

  auth.onAuthStateChanged(user => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    chatBox.innerHTML = "";

    $("account-panel").classList.toggle("hidden", !!user);
    logout.classList.toggle("hidden", !user);
    msgInput.disabled = !user;
    $("send-button").disabled = !user;

    if (!user) {
      statusEl.textContent = "Please login to chat.";
      return;
    }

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
