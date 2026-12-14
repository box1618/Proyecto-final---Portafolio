// Recuperación de contraseña: solicitud del enlace y cambio de clave.
const token = new URLSearchParams(location.hash.slice(1)).get("token");
const requestForm = document.querySelector("#request-reset");
const confirmForm = document.querySelector("#confirm-reset");
const resetStatus = document.querySelector("#reset-status");

// Si la URL trae un token, se muestra el formulario de nueva contraseña.
if (token) {
  requestForm.hidden = true;
  confirmForm.hidden = false;
  document.querySelector("#request-another-reset").hidden = false;
}

const activeForm = token ? confirmForm : requestForm;
activeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = activeForm.querySelector("button[type=submit]");
  if (button.disabled) return;

  const password = document.querySelector("#new-password").value;
  if (token && password !== document.querySelector("#repeat-password").value) {
    Artfolio.showStatus(resetStatus, "Las contraseñas no coinciden.");
    return;
  }
  button.disabled = true;
  try {
    const result = await Artfolio.request(token ? "/users/password-reset" : "/users/password-reset/request", {
      method: "POST",
      token: null,
      body: token ? { token, password } : { email: document.querySelector("#reset-email").value.trim() }
    });
    Artfolio.showStatus(resetStatus, result.message, "success");
    if (token) {
      Artfolio.clearToken();
      history.replaceState(null, "", location.pathname);
      confirmForm.reset();
      confirmForm.hidden = true;
    }
  } catch (error) {
    Artfolio.showStatus(resetStatus, error.message || "No se pudo completar la solicitud.");
  } finally {
    button.disabled = false;
  }
});
