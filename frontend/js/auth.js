const authForm = document.querySelector("[data-auth-form]");
const authStatus = document.querySelector("#auth-status");
const authParams = new URLSearchParams(window.location.search);
const RETURN_PATH = /^(?:home\.html|client-dashboard\.html|edit-profile\.html|service\.html|manage-commissions\.html|manage-services\.html)(?:\?.*)?$/;
const returnPath = validReturnPath();
const authSwitch = document.querySelector("[data-auth-switch]");

if (authSwitch && returnPath) {
  const href = new URL(authSwitch.href);
  href.searchParams.set("returnTo", returnPath);
  authSwitch.href = href.href;
}

function validReturnPath() {
  const returnTo = authParams.get("returnTo");
  return returnTo && RETURN_PATH.test(returnTo) ? returnTo : null;
}

function destinationFor(user) {
  const returnTo = returnPath;
  if (returnTo) {
    if (user.role === "client" && /^(?:home\.html|client-dashboard\.html|service\.html)/.test(returnTo)) {
      return returnTo;
    }
    if (Artfolio.isArtist(user) && /^(?:manage-|edit-profile\.html|service\.html)/.test(returnTo)) {
      return returnTo;
    }
  }
  return Artfolio.dashboardPath(user);
}

function wirePasswordToggles() {
  authForm.querySelectorAll(".password-toggle").forEach((button) => {
    const input = button.parentElement.querySelector("input");
    button.addEventListener("click", () => {
      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      button.setAttribute("aria-pressed", String(reveal));
      button.setAttribute("aria-label", reveal ? "Ocultar contraseña" : "Mostrar contraseña");
      const icon = button.querySelector("i");
      if (icon) icon.className = reveal ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
    });
  });
}

function wirePasswordStrength() {
  const passwordInput = authForm.querySelector("#password");
  const bars = authForm.querySelectorAll(".strength-bars .bar");
  const label = document.querySelector("#strength-label");
  if (!passwordInput || !bars.length) return;

  const update = () => {
    const value = passwordInput.value;
    let score = 0;
    if (value.length >= 8) score += 1;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
    if (/\d/.test(value)) score += 1;
    if (/[^A-Za-z0-9]/.test(value) || value.length >= 14) score += 1;

    const tone = score >= 3 ? "strong" : score === 2 ? "medium" : "active";
    bars.forEach((bar, index) => {
      bar.className = `bar${index < score ? ` ${tone}` : ""}`;
    });

    if (label) {
      label.textContent = ["Seguridad de la clave", "Débil", "Media", "Fuerte", "Muy fuerte"][score];
    }
  };

  passwordInput.addEventListener("input", update);
  update();
}

function wireForgotPassword() {
  const forgot = document.querySelector("#forgot-password");
  if (!forgot) return;
  forgot.addEventListener("click", () => {
    Artfolio.showStatus(
      authStatus,
      "La recuperación automática aún no está activa. Escribe a hola@artfolio.studio desde tu correo registrado y restablecemos tu acceso.",
      ""
    );
  });
}

if (Artfolio.consumeSessionExpired()) {
  Artfolio.showStatus(authStatus, "Tu sesión expiró. Inicia sesión de nuevo para continuar.", "error");
} else if (authForm.dataset.authForm === "login" && authParams.get("registered") === "1") {
  Artfolio.showStatus(authStatus, "Tu cuenta quedó registrada. Ahora inicia sesión.", "success");
}

wirePasswordToggles();
wirePasswordStrength();
wireForgotPassword();

if (Artfolio.getToken()) {
  Artfolio.request("/users/me")
    .then((result) => {
      if (result.user) window.location.replace(destinationFor(result.user));
    })
    .catch((error) => {
      // A stale token is cleared by the API helper; the form stays usable.
      if (error && error.expired && authStatus.hidden && Artfolio.consumeSessionExpired()) {
        Artfolio.showStatus(authStatus, "Tu sesión expiró. Inicia sesión de nuevo para continuar.", "error");
      }
    });
}

// register.html?tipo=artista deja preseleccionada la cuenta de artista.
if (authForm.dataset.authForm === "register" && authParams.get("tipo") === "artista") {
  const artistOption = authForm.querySelector('input[name="accountType"][value="artist"]');
  if (artistOption) artistOption.checked = true;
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
    payload.accountType = authForm.querySelector('input[name="accountType"]:checked')?.value || "client";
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
      // El registro ya devuelve un token: se abre la sesión y se va al panel del rol elegido.
      Artfolio.setToken(result.token, false, result.user);
      window.location.assign(destinationFor(result.user || {}));
      return;
    }

    const remember = authForm.querySelector("#remember").checked;
    Artfolio.setToken(result.token, remember, result.user);
    window.location.assign(destinationFor(result.user || {}));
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
