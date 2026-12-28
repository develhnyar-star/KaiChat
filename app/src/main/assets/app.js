const KAI_CHAT_LOGO =
"https://res.cloudinary.com/ll8ijq0e/image/upload/f_auto,q_auto/1000050742";

function showProfile() {
    const profileContent = document.getElementById("profileContent");

    if (!profileContent) return;

    const photoURL = currentUser?.photoURL || KAI_CHAT_LOGO;

    profileContent.innerHTML = `
        <div style="text-align:center;padding:20px;">
            <img
                src="${photoURL}"
                alt="KaiChat Profile"
                style="width:110px;height:110px;border-radius:50%;object-fit:cover;"
            >
            <h2>${currentUser?.displayName || "KaiChat User"}</h2>
        </div>
    `;
}
