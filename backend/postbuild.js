//este archivo se ejecuta solo despues de compilar (npm run build)
//le agrega a cada archivo de backend/dist un comentario arriba de "use strict" explicando para que sirve
const fs = require("node:fs");
const path = require("node:path");

const distDir = path.join(__dirname, "dist");
const comment = [
  '//"use strict" lo agrega typescript al compilar porque en tsconfig.json esta "strict": true',
  "//activa el modo estricto de javascript: marca error si usas variables sin declarar,",
  "//no deja parametros con el mismo nombre y convierte errores silenciosos en errores visibles"
].join("\n");

//esta funcion recorre una carpeta y regresa todos los archivos .js que tiene adentro
function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });
}

if (fs.existsSync(distDir)) {
  for (const file of jsFiles(distDir)) {
    const code = fs.readFileSync(file, "utf8");
    //si ya tiene el comentario o no empieza con "use strict" se deja igual
    if (!code.startsWith('"use strict";')) continue;
    fs.writeFileSync(file, `${comment}\n${code}`);
  }
}
