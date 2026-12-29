// ---------- PROFILE ----------

const CLOUD_NAME = "ll8ijq0e";
const UPLOAD_PRESET = "kaichat_profile_v2";

async function showProfile() {
  const box = el("profileContent");
  if (!box || !currentUser) return;

  try {
    const doc = await db.collection("users")
      .doc(currentUser.uid).get();

    const data = doc.exists ? doc.data() : {};
    const name = data.name || currentUser.displayName || "";
    const bio = data.bio || "";
    const photo = data.photoURL || KAI_CHAT_LOGO;

    box.innerHTML = `
      <div style="text-align:center;padding:15px;">
        <img id="profilePhotoPreview"
          src="${escapeHTML(photo)}"
          style="width:110px;height:110px;border-radius:50%;object-fit:cover;">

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
        el("profileStatus").textContent =
          "Photo selected. Save Profile dabao.";
      };

      reader.readAsDataURL(file);
    };

  } catch (error) {
    box.textContent = error.message;
  }
}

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

window.showProfile = showProfile;
window.saveProfile = saveProfile;
