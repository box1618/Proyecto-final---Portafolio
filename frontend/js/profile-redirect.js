// Sin artista, abre el directorio o la lista de comisiones antes de cargar el perfil.
if (!new URLSearchParams(location.search).get("id")) {
  location.replace(location.hash === "#commission-list" ? "pages/home.html#works" : "pages/home.html");
}
