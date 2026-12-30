/* Dashboard: fetch the current user with the stored JWT */
(async () => {
  if (!requireAuth()) return;

  const alertBox = document.getElementById("alert");
  const profile = document.getElementById("profile");
  const skeleton = document.getElementById("skeleton");
  const logoutBtn = document.getElementById("logout-btn");

  const hideSkeleton = () => {
    if (skeleton) skeleton.hidden = true;
  };

  const showAlert = (msg, type = "error") => {
    alertBox.textContent = msg;
    alertBox.className = `alert ${type}`;
    alertBox.hidden = false;
  };

  try {
    const res = await api("/auth/me", { auth: true });
    const user = res.data.user;

    document.getElementById("avatar").textContent = (user.name || "?")
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    document.getElementById("p-name").textContent = user.name;
    document.getElementById("p-email").textContent = user.email;
    document.getElementById("p-id").textContent = user.userId;
    document.getElementById("p-created").textContent = user.createdAt
      ? new Date(user.createdAt).toLocaleString()
      : "—";

    profile.hidden = false;
    hideSkeleton();
    localStorage.setItem("user", JSON.stringify(user));
  } catch (err) {
    if (err.status === 401) {
      clearSession();
      window.location.href = "/";
      return;
    }
    hideSkeleton();
    showAlert(err.message);
  }

  logoutBtn.addEventListener("click", () => {
    clearSession();
    window.location.href = "/";
  });
})();
