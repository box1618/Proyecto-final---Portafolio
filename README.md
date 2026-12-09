# Artfolio Studio

Plataforma web para que artistas visuales publiquen sus servicios de comisión y para que los clientes soliciten encargos personalizados sin depender de redes sociales ni algoritmos.

El proyecto tiene un único flujo de comisión:

```text
index.html (catálogo)
  → service.html?slug=... (detalle del servicio)
    → POST /api/commissions (solicitud del cliente)
      → client-dashboard.html (seguimiento del cliente)
      → manage-commissions.html (gestión del artista)
```

---

## Stack

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, JavaScript (ES6+) sin framework |
| **Backend** | Node.js, Express 5, TypeScript |
| **Base de datos** | MongoDB con Mongoose |
| **Autenticación** | bcrypt + JSON Web Token (JWT) |
| **Imágenes** | Cloudinary + multer |
| **Pruebas** | `node:test`, Playwright, GitHub Actions |

---

## Estructura del proyecto

```text
Proyecto-final---Portafolio/
├── backend/
│   ├── src/
│   │   ├── app.ts                 # Configura Express, CORS, rutas y errores
│   │   ├── server.ts              # Carga el entorno, conecta MongoDB y escucha
│   │   ├── conf/
│   │   │   ├── dbConnection.ts    # Conexión a MongoDB
│   │   │   └── env.ts             # Lectura y validación de variables de entorno
│   │   ├── controllers/           # Lógica de cada endpoint
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts # requireAuth y requireRole
│   │   │   └── error.middleware.ts # 404 y manejo central de errores
│   │   ├── models/                # Esquemas de Mongoose
│   │   ├── routes/                # Definición de rutas y middlewares por ruta
│   │   ├── scripts/               # Seed y limpieza de datos
│   │   ├── utils/                 # JWT, validaciones, serializadores y errores
│   │   └── .env.example           # Plantilla de variables de entorno
│   └── tests/                     # Pruebas de dominio e integración de API
├── frontend/
│   ├── index.html                 # Catálogo de servicios
│   ├── server.js                  # Servidor estático para desarrollo
│   ├── css/
│   │   ├── auth.css
│   │   ├── dashboard.css
│   │   ├── manage-commissions.css
│   │   ├── manage-services.css
│   │   ├── profile-edit.css
│   │   ├── service-detail.css
│   │   └── styles.css
│   ├── js/
│   │   ├── api.js                 # Token, fetch, errores y formato compartido
│   │   ├── auth.js                # Registro e inicio de sesión
│   │   ├── catalog.js             # Catálogo y filtros por categoría
│   │   ├── client-dashboard.js    # Comisiones y perfil del cliente
│   │   ├── config.js              # URL del API
│   │   ├── edit-profile.js        # Edición de perfil del artista
│   │   ├── manage-commissions.js  # Gestión de solicitudes (artista/admin)
│   │   ├── manage-services.js     # Creación y edición de servicios y paquetes
│   │   ├── profile.js             # Perfil público del artista
│   │   └── service-detail.js      # Detalle del servicio y envío de comisión
│   ├── pages/
│   │   ├── client-dashboard.html
│   │   ├── edit-profile.html
│   │   ├── login.html
│   │   ├── manage-commissions.html
│   │   ├── manage-services.html
│   │   ├── portfolio.html
│   │   ├── register.html
│   │   └── service.html
│   └── e2e/
│       └── auth-and-commission.spec.js
├── images/                        # Recursos estáticos
└── .github/workflows/ci.yml       # Compilación, auditoría y pruebas
```

### Cómo se conectan las capas

```text
Navegador
  → app.ts                 middlewares globales: helmet, CORS, JSON
    → routes/*.ts          elige la ruta y aplica requireAuth / requireRole
      → controllers/*.ts   valida, aplica reglas de negocio y consulta modelos
        → models/*.ts      Mongoose habla con MongoDB
          → MongoDB
      ← serializers.ts     convierte _id en id antes de responder
  ← error.middleware.ts    solo si algo falla
```

El frontend nunca habla con MongoDB. Solo conoce la API: `frontend/js/api.js` centraliza el token, las peticiones `fetch`, los errores y los formatos de precio y fecha.

---

## Modelo de datos

Solo existen tres colecciones. Los paquetes viven **dentro** de cada `ServiceListing`; no son una colección aparte.

```mermaid
erDiagram
    USERS ||--o{ COMMISSIONS : "solicita (clientId)"
    USERS ||--o{ COMMISSIONS : "recibe (artistId)"
    SERVICELISTINGS |o--o{ COMMISSIONS : "origina (catalogListingId)"
    SERVICELISTINGS ||--|{ PACKAGES : "contiene (embebidos)"

    USERS {
        ObjectId _id PK
        string name
        string email UK
        string role "client | artist | admin"
        string passwordHash "select:false"
        date birthDate
        string handle
        string avatarUrl
        string bannerUrl
        string artistTitle
        string bio
        string responseTime
        date createdAt
    }

    SERVICELISTINGS {
        ObjectId _id PK
        string slug UK
        string category
        string title
        string description
        string[] rules
        string[] images
        boolean active
        number displayOrder
        date createdAt
        date updatedAt
    }

    PACKAGES {
        ObjectId _id
        string name
        string description
        number price
        number deliveryDays
        string included
    }

    COMMISSIONS {
        ObjectId _id PK
        ObjectId clientId FK
        ObjectId artistId FK
        ObjectId catalogListingId FK
        string service
        string serviceName "snapshot"
        string packageName "snapshot"
        number budget "snapshot"
        string title
        string description
        string status
        date requestedAt
        date completedAt
    }
```

### `ServiceListing`: el catálogo

Es el servicio que el artista ofrece, con sus paquetes y precios. Existe aunque nadie lo compre y se puede editar, desactivar o reutilizar.

```text
"Retrato a color"
  - paquete Color: 85 USD, 7 días
  - paquete Línea: 45 USD, 4 días
  - activo: true
```

Un servicio debe tener entre 1 y 5 paquetes. `price` guarda el importe en dólares (USD), con un valor entre 0.01 y 1,000,000.

### `Commission`: la orden

Es una solicitud única de un cliente. Guarda el `clientId`, el `artistId`, el estado y una **copia congelada** del servicio y del paquete:

- `serviceName`, `serviceDescription`, `serviceRules`, `serviceImages`
- `packageName`, `packageDescription`, `packageIncluded`, `packageDeliveryDays`
- `budget`

**¿Por qué una copia?** Porque si el artista cambia el precio mañana, la comisión de hoy debe conservar el precio acordado. La comisión es un contrato histórico; el servicio es una oferta viva.

Estados posibles: `pending`, `accepted`, `in_progress`, `completed`, `rejected`.

### `User`

Roles `client`, `artist` y `admin`. El `passwordHash` tiene `select: false`, así que ninguna consulta normal lo devuelve; solo el login lo pide explícitamente. Los clientes se registran siempre como `client`; el rol de artista se asigna manualmente en MongoDB.

---

## Flujo de una comisión

1. **El cliente entra al catálogo** (`index.html`). `catalog.js` llama a `GET /api/services` y muestra los servicios activos.
2. **Abre el detalle** (`pages/service.html?slug=...`). `service-detail.js` llama a `GET /api/services/:slug`.
3. **Elige un paquete y escribe la descripción.** El navegador solo envía `listingId`, `packageId` y `description`.
4. **El backend calcula el precio.** `createCommission` busca el servicio y el paquete en MongoDB, toma `selectedPackage.price` y lo guarda como `budget`. El precio que mande el navegador se ignora.
5. **El cliente sigue el estado** en `client-dashboard.html` con `GET /api/commissions`, que solo devuelve sus propias comisiones.
6. **El artista las gestiona** en `manage-commissions.html` con `PATCH /api/commissions/:id/status`, que solo permite cambiar comisiones asignadas a él.
7. **El artista entrega la obra** desde la misma tarjeta con `POST /api/commissions/:id/delivery`: sube la imagen a Cloudinary y guarda la URL y un mensaje. El cliente la ve en `client-dashboard.html`.

---

## Funcionalidades

- Catálogo público de servicios con filtros por categoría.
- Perfil público del artista con foto, banner, biografía y portafolio.
- Registro e inicio de sesión con JWT; registro exclusivo para clientes.
- Edición de perfil y subida de avatar para clientes.
- Edición de perfil y subida de avatar/banner para artistas y administradores.
- Creación y edición de servicios y paquetes para artistas y administradores.
- Solicitud de comisión con paquete, descripción y precio calculado en el servidor.
- Panel del cliente con filtros por estado.
- Panel del artista para aceptar, iniciar, completar o rechazar solicitudes.

---

## Puesta en marcha

### 1. Requisitos

- Node.js 22 o superior.
- MongoDB local o una cadena de conexión de MongoDB Atlas.
- Una cuenta de Cloudinary solo si vas a subir imágenes.

### 2. Instalar dependencias

```bash
npm install
```

### 3. Configurar variables de entorno

Copia la plantilla y complétala:

```bash
cp backend/src/.env.example backend/src/.env
```

| Variable | Obligatoria | Descripción |
| :--- | :---: | :--- |
| `PORT` | No | Puerto del API. Por defecto `3000`. |
| `MONGO_URI` | Sí | Cadena de conexión de MongoDB. |
| `JWT_SECRET` | Sí | Secreto aleatorio de 32 caracteres o más. |
| `BCRYPT_SALT_ROUNDS` | No | Rondas de bcrypt. Por defecto `10`. |
| `ALLOW_ORIGIN` | No | Orígenes permitidos por CORS, separados por coma. |
| `CLOUDINARY_CLOUD_NAME` | No | Nombre del cloud de Cloudinary. |
| `CLOUDINARY_API_KEY` | No | API key de Cloudinary. |
| `CLOUDINARY_API_SECRET` | No | API secret de Cloudinary. |

Si no defines `ALLOW_ORIGIN`, CORS queda abierto; en producción conviene restringirlo al dominio del frontend. Sin credenciales de Cloudinary, el resto del catálogo funciona, pero las subidas de imagen responden con un error explícito.

### 4. Iniciar MongoDB (opcional con Docker)

```bash
docker run -d --name artfolio-mongo -p 27017:27017 mongo:7
```

Y usa `MONGO_URI=mongodb://127.0.0.1:27017/artfolio`.

### 5. Cargar los servicios de ejemplo

```bash
npm run seed:services
```

El seed solo agrega los servicios que todavía no existen; no sobrescribe cambios.

Con una cuenta de artista ya creada, `npm run seed:portfolio -- correo@ejemplo.com` agrega cuatro obras de muestra a esa cuenta. Las reproducciones son de dominio público y proceden de The Met Open Access: [Hokusai](https://www.metmuseum.org/art/collection/search/45434), [David](https://www.metmuseum.org/art/collection/search/436105), [Bruegel](https://www.metmuseum.org/art/collection/search/435809) y [Van Gogh](https://www.metmuseum.org/art/collection/search/437984).

El directorio de artistas enlaza a cada perfil y galería. Desde **Mi portafolio**, cada artista puede publicar o quitar obras de su propia galería pública. La subida de archivos usa Cloudinary; para publicar por URL no se necesitan sus credenciales. En ambos casos la galería enmarca las imágenes automáticamente.

### 6. Arrancar el proyecto

En una terminal:

```bash
npm run dev
```

En otra:

```bash
npm run frontend
```

Abre `http://localhost:5500`. El API queda en `http://localhost:3000`. Si cambias el puerto o la URL del API, actualiza `frontend/js/config.js`.

### 7. Crear la cuenta de artista

En el registro elige **Soy artista** (o abre `pages/register.html?tipo=artista`). La cuenta se guarda con rol `artist`, se inicia sesión automáticamente y se abre el panel de artista. Una cuenta `admin` solo se puede crear cambiando el `role` directamente en MongoDB.

No hace falta configurar ningún `_id` en el `.env`: el **artista principal** (el que aparece en la portada y recibe los servicios antiguos sin dueño) es la cuenta `artist` o `admin` más antigua. Los artistas que se registran después no lo reemplazan.

### Scripts disponibles

| Comando | Qué hace |
| :--- | :--- |
| `npm run dev` | Inicia el API con `ts-node`. |
| `npm run build` | Compila TypeScript a `backend/dist/`. |
| `npm start` | Ejecuta la versión compilada. |
| `npm run frontend` | Sirve el frontend en `http://localhost:5500`. |
| `npm run seed:services` | Crea los servicios de ejemplo. |
| `npm run cleanup:client-profile-fields` | Limpia campos profesionales antiguos de clientes. |
| `npm test` | Pruebas de dominio e integración del API. |
| `npm run test:coverage` | Ejecuta las pruebas y genera el reporte de cobertura. |
| `npm run test:e2e` | Flujo de navegador con Playwright. |
| `npm run test:all` | Ejecuta todo. |

---

## API

Los identificadores que expone la API usan `id` en lugar de `_id`. Los errores se devuelven como `{ "error": "..." }`. Cuando una respuesta exitosa incluye un mensaje, usa `message`.

### Públicos

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Comprueba que el API responde. |
| `POST` | `/api/users/register` | Registra una cuenta. `accountType` puede ser `client` (por defecto) o `artist`; nunca `admin`. Devuelve un token para iniciar sesión. Limitado a 10 intentos por 15 minutos. |
| `POST` | `/api/users/login` | Inicia sesión y devuelve un JWT. Limitado a 10 intentos por 15 minutos. |
| `GET` | `/api/users/artist` | Perfil público del artista principal (la cuenta `artist` o `admin` más antigua). |
| `GET` | `/api/users/artists` | Lista pública de artistas para la página de inicio. |
| `GET` | `/api/users/:id` | Perfil público de un usuario. |
| `GET` | `/api/services` | Servicios activos del catálogo. Con `?artist=<id>` devuelve solo los de ese artista (los servicios antiguos sin dueño cuentan como del artista principal). |
| `GET` | `/api/services/:slug` | Detalle de un servicio. |

### Autenticados

| Método | Ruta | Rol | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users/me` | Cualquiera | Perfil propio. |
| `PATCH` | `/api/users/me` | Cualquiera | Actualiza el perfil propio. |
| `POST` | `/api/users/me/avatar` | Cualquiera | Sube avatar (máx. 5 MB). |
| `POST` | `/api/users/me/banner` | artist, admin | Sube banner (máx. 5 MB). |
| `GET` | `/api/commissions` | Cualquiera | Cliente: las suyas. Artista: las asignadas. Admin: todas. El artista solo recibe los enlaces de las referencias cuando la comisión está aceptada, en progreso o completada. |
| `POST` | `/api/commissions` | client | Crea una solicitud. El precio sale de MongoDB. Acepta `referenceImages` (máx. 10 URLs subidas con la ruta de abajo). |
| `POST` | `/api/commissions/references` | client | Sube hasta 10 imágenes de referencia (campo `images`, 5 MB c/u) a Cloudinary. |
| `PATCH` | `/api/commissions/:id/status` | artist, admin | El artista actualiza las asignadas; el administrador puede actualizar cualquiera. |
| `POST` | `/api/commissions/:id/delivery` | artist, admin | Envía la obra al cliente (imagen de máx. 5 MB + mensaje opcional). Requiere una comisión aceptada o en progreso. |
| `GET` | `/api/services/manage` | artist, admin | Servicios editables, incluidos los inactivos. |
| `POST` | `/api/services` | artist, admin | Crea un servicio con paquetes; queda a nombre de quien lo crea. Cada artista solo ve y edita los suyos; el admin, todos. |
| `PUT` | `/api/services/:id` | artist, admin | Actualiza un servicio. |
| `POST` | `/api/services/images` | artist, admin | Sube imágenes del servicio. |

El JWT se envía como `Authorization: Bearer <token>`. Dura siete días y no se guarda en el servidor: es *stateless*.

---

## Seguridad

- **Contraseñas:** entre 8 y 128 caracteres, con mayúscula, minúscula y número. El backend valida también `repeatPassword`; no confía en el navegador.
- **Hash:** bcrypt con rondas configurables. `passwordHash` nunca se devuelve en las respuestas.
- **JWT:** firmado con `JWT_SECRET`, expira en 7 días. `requireAuth` valida el token y comprueba que el usuario siga existiendo.
- **Roles:** `requireRole` decide qué rol puede ejecutar cada ruta.
- **Autorización por dueño:** las comisiones y los perfiles se filtran por `clientId`, `artistId` o `userId`. Conocer un `id` no da acceso.
- **Rate limiting:** 10 intentos por 15 minutos en registro y login.
- **Cabeceras:** `helmet()`.
- **CORS:** restringido a los orígenes de `ALLOW_ORIGIN` cuando se configura.
- **Cuerpo JSON:** máximo 32 KB.
- **Subidas:** máximo 5 MB por archivo; un archivo por petición para avatar o banner y hasta seis para imágenes de servicio.
- **Secretos:** `backend/src/.env` nunca se sube a Git.

---

## Pruebas y CI

Las pruebas de integración usan una base MongoDB dedicada y la vacían al iniciar. Para ejecutarlas localmente necesitas MongoDB corriendo:

```bash
TEST_MONGO_URI="mongodb://127.0.0.1:27017/artfolio_test" npm test
```

Para medir la cobertura (el umbral del proyecto es 90%):

```bash
TEST_MONGO_URI="mongodb://127.0.0.1:27017/artfolio_test" npm run test:coverage
```

El reporte cubre controladores, middleware, modelos, rutas y utilidades. La suite actual supera el 99% de líneas.

Para el flujo de navegador, instala Chromium una vez:

```bash
npx playwright install chromium
E2E_MONGO_URI="mongodb://127.0.0.1:27017/artfolio_e2e" npm run test:e2e
```

`npm run test:all` ejecuta ambas suites. Si las URI no están definidas, las pruebas de integración se omiten.

GitHub Actions (`.github/workflows/ci.yml`) ejecuta en cada push a `main` y en cada pull request:

```text
npm ci → npm run build → npm audit --audit-level=high → npm test → npm run test:e2e
```

---

## Autor

Fátima Ávila Mendoza — Lead Developer & UI/UX Designer.
