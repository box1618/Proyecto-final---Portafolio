const authForm = document.querySelector("[data-auth-form]");
const authStatus = document.querySelector("#auth-status");
const authParams = new URLSearchParams(window.location.search);

function validReturnPath() {
  const returnTo = authParams.get("returnTo");
  return returnTo && /^(?:client-dashboard\.html|edit-profile\.html|service\.html)(?:\?.*)?$/.test(returnTo)
    ? returnTo
    : "../index.html";
}

if (authForm.dataset.authForm === "login" && authParams.get("registered") === "1") {
  Artfolio.showStatus(authStatus, "Tu cuenta quedó registrada. Ahora inicia sesión.", "success");
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!authForm.reportValidity()) return;

  const mode = authForm.dataset.authForm;
  const email = authForm.querySelector("#email").value.trim();
  const password = authForm.querySelector("#password").value;
  const payload = { email, password };

  if (mode === "register") {
    const confirmation = authForm.querySelector("#confirm-password").value;
    if (password !== confirmation) {
      Artfolio.showStatus(authStatus, "Las contraseñas no coinciden.", "error");
      return;
    }

    payload.repeatPassword = confirmation;

    const day = authForm.querySelector("#birth-day").value.padStart(2, "0");
    const month = authForm.querySelector("#birth-month").value;
    const year = authForm.querySelector("#birth-year").value;
    payload.name = authForm.querySelector("#username").value.trim();
    payload.birthDate = `${year}-${month}-${day}`;
  }

  const submitButton = authForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  Artfolio.showStatus(authStatus, "Procesando…", "");

  try {
    const result = await Artfolio.request(`/users/${mode}`, {
      method: "POST",
      body: payload,
      token: null
    });

    if (mode === "register") {
      window.location.assign("login.html?registered=1");
      return;
    }

    const remember = authForm.querySelector("#remember").checked;
    Artfolio.setToken(result.token, remember);
    const destination = result.user?.role === "client"
      ? authParams.has("returnTo")
        ? validReturnPath()
        : "client-dashboard.html"
      : "../index.html";
    window.location.assign(destination);
  } catch (error) {
    Artfolio.showStatus(
      authStatus,
      error instanceof Error ? error.message : "No se pudo conectar con el servidor.",
      "error"
    );
  } finally {
    submitButton.disabled = false;
  }
});
