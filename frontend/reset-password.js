
const API_BASE = "https://resumeiq-backend-3eh1.onrender.com";

const resetForm = document.getElementById("resetForm");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

// Get reset token from email link
const params = new URLSearchParams(window.location.search);
const resetToken = params.get("token");

if (!resetToken) {
  message.style.color = "#dc2626";
  message.textContent = "Invalid reset link. Please request a new password reset link.";
  submitBtn.disabled = true;
}

resetForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  message.textContent = "";

  if (!resetToken) {
    message.style.color = "#dc2626";
    message.textContent = "Invalid reset link. Please request a new one.";
    return;
  }

  if (password.length < 8 || password.length > 72) {
    message.style.color = "#dc2626";
    message.textContent = "Password must contain between 8 and 72 characters.";
    return;
  }

  if (password !== confirmPassword) {
    message.style.color = "#dc2626";
    message.textContent = "Passwords do not match.";
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Resetting...";

  try {
    const response = await fetch(`${API_BASE}/api/auth/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        token: resetToken,
        password
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Password reset failed.");
    }

    message.style.color = "#16834a";
    message.textContent = data.message;

    resetForm.reset();

    // Remove the token from the browser URL after successful reset
    window.history.replaceState({}, document.title, "reset-password.html");

    setTimeout(() => {
      window.location.href = "login.html";
    }, 2500);

  } catch (error) {
    message.style.color = "#dc2626";
    message.textContent = error.message;

  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Reset Password";
  }
});
