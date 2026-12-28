async function showProfile() {
  const box = el("profileContent");
  if (!box || !currentUser) return;

  const uid = currentUser.uid;
  box.textContent = "Loading...";

  try {
    const doc = await db.collection("users").doc(uid).get();
    if (!currentUser || currentUser.uid !== uid) return;

    const user = doc.data() || {};
    const name = user.username || currentUser.displayName || "User";

    const card = document.createElement("div");
    card.className = "profile-card";

    const avatar = document.createElement("div");
    avatar.className = "profile-avatar";
    avatar.textContent = Array.from(name.trim())[0]?.toUpperCase() || "K";

    const heading = document.createElement("h3");
    heading.textContent = name;

    const email = document.createElement("p");
    email.className = "profile-email";
    email.textContent = currentUser.email || "";

    const bio = document.createElement("p");
    bio.className = "profile-bio";
    bio.textContent = user.bio || "No bio yet.";

    card.append(avatar, heading, email, bio);
    box.replaceChildren(card);
  } catch (e) {
    box.textContent = "Profile error: " + e.message;
  }
}
