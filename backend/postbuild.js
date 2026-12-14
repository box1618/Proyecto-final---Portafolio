// Se ejecuta automáticamente después de compilar con "npm run build".
// Añade a cada archivo de backend/dist un comentario que explica el propósito de "use strict".
const fs = require("node:fs");
const path = require("node:path");

const distDir = path.join(__dirname, "dist");
// Texto que explica el modo estricto agregado por TypeScript.
const comment = [
  '// TypeScript añade "use strict" al compilar porque tsconfig.json activa "strict": true.',
  "// Este modo convierte errores silenciosos en fallos visibles: variables sin declarar,",
  "// parámetros duplicados y asignaciones que JavaScript ignoraría."
].join("\n");

// Devuelve, de forma recursiva, todos los archivos .js contenidos en una carpeta.
function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });
}

// Solo actúa cuando compile existe la carpeta dist.
if (fs.existsSync(distDir)) {
  for (const file of jsFiles(distDir)) {
    const code = fs.readFileSync(file, "utf8");
    // Omite los archivos que ya tienen el comentario o que no empiezan con "use strict".
    if (!code.startsWith('"use strict";')) continue;
    fs.writeFileSync(file, `${comment}\n${code}`);
  }
}
