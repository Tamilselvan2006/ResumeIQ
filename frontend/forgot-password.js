
const API_BASE = "https://resumeiq-backend-3eh1.onrender.com";

const forgotForm = document.getElementById("forgotForm");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submitBtn");

forgotForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();

  message.textContent = "";
  submitBtn.disabled = true;
  submitBtn.textContent = "Sending...";

  try {
    const response = await fetch(`${API_BASE}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Something went wrong.");
    }

    message.style.color = "#16834a";
    message.textContent = data.message;

  } catch (error) {
    message.style.color = "#dc2626";
    message.textContent = error.message;

  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Send Reset Link";
  }
});
