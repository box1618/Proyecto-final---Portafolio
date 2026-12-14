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
| **Imágenes** | MongoDB + multer + Sharp; Cloudinary opcional |
| **Pruebas** | `node:test`, Playwright, GitHub Actions |

---

## Estructura del proyecto

```text
Proyecto-final---Portafolio/
├── backend/
│   ├── src/
│   │   ├── app.ts                 # API, estáticos, CORS y cabeceras de seguridad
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
│   │   ├── home.css
│   │   ├── manage-commissions.css
│   │   ├── manage-portfolio.css
│   │   ├── manage-services.css
│   │   ├── portfolio.css
│   │   ├── profile-edit.css
│   │   ├── service-detail.css
│   │   ├── styles.css
│   │   └── theme.css
│   ├── js/
│   │   ├── api.js                 # Token, fetch, errores y formato compartido
│   │   ├── auth.js                # Registro e inicio de sesión
│   │   ├── catalog.js             # Catálogo y filtros por categoría
│   │   ├── client-dashboard.js    # Comisiones y perfil del cliente
│   │   ├── commission-card.js     # Tarjeta desplegable de solicitud
│   │   ├── config.js              # URL del API
│   │   ├── edit-profile.js        # Edición de perfil del artista
│   │   ├── home.js                # Directorio de artistas
│   │   ├── manage-commissions.js  # Gestión de solicitudes (artista/admin)
│   │   ├── manage-portfolio.js    # Curaduría del portafolio
│   │   ├── manage-services.js     # Creación y edición de servicios y paquetes
│   │   ├── portfolio.js           # Portafolio público del artista
│   │   ├── profile.js             # Perfil público del artista
│   │   ├── reset-password.js      # Recuperación de contraseña
│   │   ├── service-detail.js      # Detalle del servicio y envío de comisión
│   │   ├── session-ui.js          # Menú y sesión compartidos
│   │   └── ticket.js              # Ticket imprimible de la solicitud
│   ├── pages/
│   │   ├── client-dashboard.html
│   │   ├── edit-profile.html
│   │   ├── home.html
│   │   ├── login.html
│   │   ├── manage-commissions.html
│   │   ├── manage-portfolio.html
│   │   ├── manage-services.html
│   │   ├── portfolio.html
│   │   ├── register.html
│   │   ├── reset-password.html
│   │   └── service.html
│   └── e2e/
│       └── auth-and-commission.spec.js
├── images/                        # Recursos estáticos
├── render.yaml                    # Blueprint de Render (servicio único)
├── railway.json                   # Configuración de despliegue en Railway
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

En producción, `app.ts` publica también `frontend/` e `images/` desde el mismo proceso, así que el navegador usa `/api` en el mismo origen y no necesita CORS. En desarrollo se mantienen dos procesos separados para recargar el frontend sin reiniciar el API.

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

Estados posibles: `pending`, `accepted`, `in_progress`, `delivered`, `completed`, `rejected`. El panel usa **Entregada** como estado final de las nuevas solicitudes. `completed` se conserva para el historial y la compatibilidad de la API.

### `User`

Roles `client`, `artist` y `admin`. Se puede registrar una cuenta de cliente o artista; el registro no concede el rol de administrador. El `passwordHash` queda fuera de las consultas normales y nunca sale por la API.

---

## Flujo de una comisión

1. **El cliente entra al directorio** (`pages/home.html`). Puede explorar servicios activos y abrir el perfil de su artista.
2. **Abre el detalle** (`pages/service.html?slug=...`). `service-detail.js` llama a `GET /api/services/:slug`.
3. **Elige un paquete, escribe la descripción y, si quiere, adjunta referencias.** Las imágenes se suben primero; el navegador envía `listingId`, `packageId`, `description` y los comprobantes de la subida.
4. **El backend calcula el precio.** `createCommission` busca el servicio y el paquete en MongoDB, toma `selectedPackage.price` y lo guarda como `budget`. El precio que mande el navegador se ignora.
5. **El cliente sigue el estado** en `client-dashboard.html` con `GET /api/commissions`, que solo devuelve sus propias comisiones.
6. **El artista abre la solicitud** en `manage-commissions.html` para ver el encargo y sus referencias. Puede aceptar o rechazar una solicitud pendiente. Una solicitud aceptada puede marcarse en progreso.
7. **El artista entrega la obra** al subir el archivo. MongoDB guarda la imagen de forma privada por defecto y la solicitud cambia automáticamente a **Entregada**. El cliente puede desplegarla y abrir la obra en `client-dashboard.html`.

---

## Funcionalidades

- Catálogo público de servicios con filtros por categoría.
- Perfil público del artista con foto, banner, biografía y portafolio.
- Registro para clientes y artistas, inicio de sesión con JWT y recuperación de contraseña por correo.
- Edición de perfil y subida de avatar para clientes.
- Edición de perfil y subida de avatar/banner para artistas y administradores.
- Creación y edición de servicios y paquetes para artistas y administradores.
- Solicitud de comisión con paquete, descripción y precio calculado en el servidor.
- Panel del cliente con filtros por estado.
- Panel del artista para aceptar, iniciar, entregar o rechazar solicitudes. Con sesión de artista se navega por el panel propio; el directorio público sigue disponible para visitantes y clientes.

---

## Puesta en marcha

### 1. Requisitos

- Node.js 22 o superior.
- MongoDB local o una cadena de conexión de MongoDB Atlas.
- Las subidas de imágenes funcionan con la misma base de MongoDB; no necesitas una cuenta de Cloudinary.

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
| `NODE_ENV` | No | `development` por defecto. En producción usa `production`; activa el frontend integrado y deja de leer `backend/src/.env`. |
| `PORT` | No | Puerto del proceso (API y frontend integrado). Por defecto `3000`. |
| `SERVE_FRONTEND` | No | `true` o `false`. En producción se activa automáticamente; permite forzarlo o desactivarlo. |
| `FRONTEND_API_BASE_URL` | No | URL que recibe el navegador. `/api` por defecto y recomendado con el frontend integrado. Si usas otro dominio, debe ser HTTPS. |
| `MONGO_URI` | Sí | Cadena de conexión de MongoDB. |
| `JWT_SECRET` | Sí | Secreto aleatorio de 32 caracteres o más. |
| `BCRYPT_SALT_ROUNDS` | No | Rondas de bcrypt. Por defecto `10`; en producción se recomienda `12`. |
| `ALLOW_ORIGIN` | No | Orígenes permitidos por CORS, separados por coma. No hace falta si el frontend y el API comparten dominio. |
| `TRUST_PROXY_HOPS` | No | Número fijo de proxies de confianza entre el cliente y el API, por defecto `0`. En Render o Railway usa `1`. |
| `MEDIA_STORAGE` | No | `mongo` por defecto. `cloudinary` es una alternativa optativa. |
| `CLOUDINARY_CLOUD_NAME` | No | Solo para el proveedor opcional o archivos anteriores de Cloudinary. |
| `CLOUDINARY_API_KEY` | No | API key de Cloudinary. |
| `CLOUDINARY_API_SECRET` | No | API secret de Cloudinary. |
| `SMTP_URL` | Una opción para recuperación | URL `smtp://` (STARTTLS) o `smtps://` (TLS directo). Tiene prioridad si la configuras. |
| `RESEND_API_KEY` | Alternativa para recuperación | Clave de Resend si no usas SMTP. |
| `PASSWORD_RESET_FROM` | Para recuperación | Remitente autorizado por tu servidor SMTP o por el dominio verificado en Resend. |
| `PUBLIC_FRONTEND_URL` | Para recuperación | URL base pública del frontend. HTTPS en producción. |

En producción se bloquea CORS por defecto; si el frontend y el API viven en dominios distintos, configura `ALLOW_ORIGIN` con el origen del frontend. Con el servicio único de `render.yaml` o `railway.json` ambos comparten dominio y no necesitas esa variable. MongoDB almacena las nuevas imágenes junto con los datos de la aplicación; incluye sus colecciones en las copias de seguridad y considera su espacio al dimensionar la base.

En producción, `NODE_ENV=production` hace que el proceso lea únicamente las variables del proveedor y no un archivo `.env` local. Así los secretos se configuran en el panel de Render o Railway y nunca se copian al repositorio.

Para recuperar la contraseña, configura `PUBLIC_FRONTEND_URL` con la dirección donde el usuario puede abrir la página, `PASSWORD_RESET_FROM` y uno de los dos proveedores. En desarrollo puedes usar un buzón SMTP local (por ejemplo, `SMTP_URL=smtp://127.0.0.1:1025`). En producción el remitente y el servidor deben estar autorizados y el frontend debe usar HTTPS. Los enlaces vencen a los 30 minutos.

### 4. Iniciar MongoDB (opcional con Docker)

```bash
docker run -d --name artfolio-mongo -p 27017:27017 mongo:7
```

Y usa `MONGO_URI=mongodb://127.0.0.1:27017/artfolio`.

### 5. Cargar los servicios de ejemplo

Primero crea la cuenta de artista que será dueña de esos servicios (pasos 6 y 7). Luego ejecuta:

```bash
npm run seed:services -- correo@ejemplo.com
```

El seed solo agrega los servicios que todavía no existen; no sobrescribe cambios.

Con una cuenta de artista ya creada, `npm run seed:portfolio -- correo@ejemplo.com` agrega cuatro obras de muestra a esa cuenta. Las reproducciones son de dominio público y proceden de The Met Open Access: [Hokusai](https://www.metmuseum.org/art/collection/search/45434), [David](https://www.metmuseum.org/art/collection/search/436105), [Bruegel](https://www.metmuseum.org/art/collection/search/435809) y [Van Gogh](https://www.metmuseum.org/art/collection/search/437984).

El directorio de artistas enlaza a cada perfil y galería. Desde **Mi portafolio**, cada artista puede subir un archivo JPG, PNG, WebP o GIF de hasta 5 MB, pegar una URL o quitar una obra. La galería enmarca las imágenes automáticamente.

### 6. Arrancar el proyecto

En una terminal:

```bash
npm run dev
```

En otra:

```bash
npm run frontend
```

Abre `http://localhost:5500`. El API queda en `http://localhost:3000`. Si cambias el puerto del API, arranca el frontend con `FRONTEND_API_BASE_URL=http://localhost:3100/api npm run frontend`.

Para probar el modo de producción en un solo proceso:

```bash
npm run build
NODE_ENV=production \
MONGO_URI="mongodb://127.0.0.1:27017/artfolio" \
JWT_SECRET="$(openssl rand -hex 32)" \
npm start
```

Abre `http://localhost:3000`. En este modo `npm start` publica el API, el frontend y las imágenes juntos; no ejecutes `npm run frontend` en paralelo.

### 7. Crear la cuenta de artista

En el registro elige **Soy artista** (o abre `pages/register.html?tipo=artista`). La cuenta se guarda con rol `artist`, se inicia sesión automáticamente y se abre el panel de artista. Una cuenta `admin` solo se puede crear cambiando el `role` directamente en MongoDB.

El catálogo solo publica servicios asignados a una cuenta de artista o administrador. Registrarse como artista no cambia el dueño de ningún servicio.

### Despliegue en producción

El proyecto se publica como **un único servicio Node**: `npm start` arranca el API y publica el frontend en el mismo puerto. `render.yaml` y `railway.json` ya definen la compilación, el arranque y el health check, así que no hace falta crear un servicio aparte para el frontend ni configurar un proxy manual.

#### 1. Preparar MongoDB Atlas

1. Crea un clúster gratuito **M0** en [MongoDB Atlas](https://www.mongodb.com/atlas).
2. En **Database Access** crea un usuario exclusivo con el rol `readWrite` sobre `artfolio`.
3. En **Network Access** autoriza las IP o rangos de salida del servicio. En Render se consultan en **Connect → Outbound**. Si el primer arranque falla mientras configuras el acceso, vuelve a desplegar tras autorizar los rangos.
4. Copia la cadena de conexión `mongodb+srv://.../artfolio?retryWrites=true&w=majority` y guárdala como `MONGO_URI`.

No reutilices la credencial histórica que aparece en `1e8c7d7`. Revócala en Atlas y usa una nueva; borrar el archivo o reescribir el historial no sustituye la rotación. La CI bloquea nuevos archivos `.env` versionados.

#### 2. Desplegar en Render (recomendado)

1. Integra los cambios en `main` mediante un PR desde `develop`. Render espera a que pasen los checks para los despliegues automáticos.
2. En Render elige **New → Blueprint** y selecciona este repositorio.
3. Render leerá `render.yaml` y creará el servicio web `artfolio` con `npm ci --include=dev && npm run build` y `npm start`.
4. Introduce `MONGO_URI` en el panel. Render genera `JWT_SECRET` automáticamente.
5. Confirma el despliegue y espera a que `/api/ready` compruebe la conexión con Atlas.

El plan gratuito de Render suspende el servicio tras un periodo de inactividad; la primera visita puede tardar unos segundos en despertarlo.

#### 3. Desplegar en Railway

1. En Railway elige **New Project → Deploy from GitHub** y selecciona el repositorio.
2. Selecciona `main` y activa **Wait for CI**. Railway detecta Node.js y aplica `railway.json`.
3. En **Variables** define, como mínimo:

| Variable | Valor |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `SERVE_FRONTEND` | `true` |
| `TRUST_PROXY_HOPS` | `1` |
| `BCRYPT_SALT_ROUNDS` | `12` |
| `MEDIA_STORAGE` | `mongo` |
| `MONGO_URI` | Cadena de Atlas. |
| `JWT_SECRET` | Genera un secreto con `openssl rand -hex 32` y guárdalo en Railway. |

4. Genera un dominio público en **Settings → Networking** y abre la URL.

#### 4. Verificar el despliegue

```bash
curl -fsS https://TU-DOMINIO/api/health
curl -fsS https://TU-DOMINIO/api/ready
curl -fsS https://TU-DOMINIO/ | grep -q "Artfolio"
```

Después prueba el flujo real: registra una cuenta de artista, publica un servicio con una imagen, registra una cuenta de cliente y envía una solicitud. Comprueba que la imagen se ve y que la comisión aparece en ambos paneles. La CI ejecuta un **Smoke test de producción** en cada push: compila, arranca el proceso único y verifica `/api/health`, `/api/ready`, la portada y `/js/config.js`.

#### 5. Actualizar una instalación existente

1. Haz una copia de seguridad de MongoDB antes de cambiar la versión.
2. **Servicios anteriores:** `npm run migrate:service-owners -- correo-del-artista` inventaría los servicios sin dueño; repite con `--apply` solo si ese artista es el destinatario correcto. El comando no cambia propietarios existentes. Los servicios sin dueño quedan ocultos hasta asignarlos; las comisiones existentes conservan su artista.
3. **Imágenes anteriores:** si instalaste Artfolio con Cloudinary y tienes entregas o referencias públicas, `npm run migrate:commission-media` las inventaría. Repite con `--apply` durante una ventana sin escrituras para convertirlas a Cloudinary autenticado, invalidar la caché pública y actualizar MongoDB sin cambiar mensajes o fechas. Conserva las credenciales de esa cuenta para abrir los archivos ya migrados; las nuevas subidas no las requieren. Revisa manualmente los enlaces de otras cuentas. Los archivos ya descargados no se pueden revocar.
4. Despliega el nuevo commit. Las migraciones se ejecutan una sola vez y no forman parte del arranque automático.

#### 6. Correo y protección de GitHub

El despliegue funciona sin correo, pero la recuperación de contraseña queda inactiva. Para activarla, configura `PUBLIC_FRONTEND_URL` con la URL HTTPS final, `PASSWORD_RESET_FROM` y `RESEND_API_KEY` (o `SMTP_URL`). Verifica la entrega a una cuenta real antes de anunciar el servicio.

Un administrador puede exigir PR y el check `validate` para `main` y `develop`, bloquear borrados y force-push, y activar la protección contra secretos si está disponible.

### Scripts disponibles

| Comando | Qué hace |
| :--- | :--- |
| `npm run dev` | Inicia el API con `ts-node`. |
| `npm run build` | Compila TypeScript a `backend/dist/`. |
| `npm start` | Ejecuta la versión compilada; en producción publica API y frontend en el mismo puerto. |
| `npm run frontend` | Sirve el frontend en `http://localhost:5500`. |
| `npm run seed:services -- correo` | Crea los servicios de ejemplo para ese artista. |
| `npm run migrate:service-owners -- correo [--apply]` | Detecta o asigna servicios antiguos sin dueño. |
| `npm run migrate:commission-media -- [--apply]` | Detecta o migra referencias y entregas públicas de la cuenta Cloudinary configurada. |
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
| `GET` | `/api/ready` | Comprueba que MongoDB responde. Devuelve 503 si no está disponible. |
| `POST` | `/api/users/register` | Registra una cuenta. `accountType` puede ser `client` (por defecto) o `artist`; nunca `admin`. Devuelve un token para iniciar sesión. Limitado a 10 intentos por 15 minutos. |
| `POST` | `/api/users/login` | Inicia sesión y devuelve un JWT. Limitado a 10 intentos por 15 minutos. |
| `POST` | `/api/users/password-reset/request` | Recibe `email`; envía el enlace si hay cuenta sin revelar su existencia en la respuesta. |
| `POST` | `/api/users/password-reset` | Recibe `token` y `password`; el enlace de un solo uso vence a los 30 minutos. |
| `GET` | `/api/users/artist` | Perfil público del artista principal (la cuenta `artist` o `admin` más antigua). |
| `GET` | `/api/users/artists` | Directorio público. Con una sesión de artista solo devuelve su propio perfil. |
| `GET` | `/api/users/:id` | Perfil público de un usuario. |
| `GET` | `/api/services` | Servicios activos con dueño válido. Con `?artist=<id>` filtra por artista. Una sesión de artista solo puede consultar sus propios servicios. |
| `GET` | `/api/services/:slug` | Detalle de un servicio. Los artistas con sesión no pueden consultar fichas ajenas aunque tengan el enlace. |

### Autenticados

| Método | Ruta | Rol | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users/me` | Cualquiera | Perfil propio. |
| `PATCH` | `/api/users/me` | Cualquiera | Actualiza el perfil propio. |
| `POST` | `/api/users/me/avatar` | Cualquiera | Sube avatar (máx. 5 MB). |
| `POST` | `/api/users/me/banner` | artist, admin | Sube banner (máx. 5 MB). |
| `POST` | `/api/users/me/portfolio` | artist, admin | Publica una obra con archivo o URL. |
| `DELETE` | `/api/users/me/portfolio/:workId` | artist, admin | Quita una obra del portafolio propio. |
| `GET` | `/api/commissions` | Cualquiera | Cliente: las suyas. Artista: las asignadas. Admin: todas. El artista recibe los enlaces a las referencias una vez aceptada la solicitud. |
| `POST` | `/api/commissions` | client | Crea una solicitud. El precio sale de MongoDB. Acepta `referenceImages` con hasta 10 comprobantes de la ruta de subida. La respuesta incluye los datos del ticket (servicio, paquete, días de entrega, artista y total). |
| `POST` | `/api/commissions/references` | client | Sube hasta 10 referencias privadas (campo `images`, 5 MB por archivo) y devuelve sus comprobantes. |
| `PATCH` | `/api/commissions/:id/status` | artist, admin | Actualiza una comisión autorizada según sus transiciones. Para completar se requiere una entrega. |
| `POST` | `/api/commissions/:id/delivery` | artist, admin | Envía una imagen de hasta 5 MB y cambia el estado a `delivered`. Permite reemplazar la entrega mientras la comisión conserva ese estado. |
| `GET` | `/api/services/manage` | artist, admin | Servicios editables, incluidos los inactivos. |
| `POST` | `/api/services` | artist, admin | Crea un servicio con paquetes; queda a nombre de quien lo crea. Cada artista solo ve y edita los suyos; el admin, todos. |
| `PUT` | `/api/services/:id` | artist, admin | Actualiza un servicio. |
| `POST` | `/api/services/images` | artist, admin | Sube imágenes del servicio. |

El JWT se envía como `Authorization: Bearer <token>`. Dura siete días; el cambio de contraseña invalida los tokens emitidos anteriormente.

---

## Seguridad

- **Contraseñas:** mínimo 8 caracteres y máximo 72 bytes UTF-8, con mayúscula, minúscula y número. Si una cuenta antigua usaba una contraseña más larga, debe restablecerla.
- **Hash:** bcrypt con rondas configurables. `passwordHash` nunca se devuelve en las respuestas.
- **JWT:** firmado con `JWT_SECRET`, expira en 7 días. `requireAuth` valida el token y comprueba que el usuario siga existiendo.
- **Roles:** `requireRole` decide qué rol puede ejecutar cada ruta.
- **Autorización por dueño:** las comisiones y los perfiles se filtran por `clientId`, `artistId` o `userId`. Conocer un `id` no da acceso.
- **Rate limiting:** 10 intentos por 15 minutos en registro y login.
- **Cabeceras:** `helmet()` con una política de contenido (CSP) compatible con el frontend, Font Awesome y Google Fonts.
- **CORS:** restringido a los orígenes de `ALLOW_ORIGIN` cuando se configura. En el servicio único no hace falta porque el navegador usa el mismo origen.
- **Cuerpo JSON:** máximo 32 KB.
- **Subidas:** máximo 5 MB por archivo; un archivo por petición para avatar o banner y hasta seis para imágenes de servicio.
- **Medios privados:** las referencias y entregas nuevas se guardan como privadas en MongoDB y se abren con enlaces firmados de 15 minutos para usuarios autorizados. Si un enlace vence, se renueva al recargar el panel. Las imágenes de perfiles y galerías siguen siendo públicas.
- **Secretos:** en desarrollo usa `backend/src/.env.example` como plantilla; en producción configúralos en el panel del proveedor. `NODE_ENV=production` no lee `backend/src/.env`.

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

El reporte desglosa la cobertura de los archivos que ejercita la suite.

Para el flujo de navegador, instala Chromium una vez:

```bash
npx playwright install chromium
E2E_MONGO_URI="mongodb://127.0.0.1:27017/artfolio_e2e" npm run test:e2e
```

`npm run test:all` ejecuta ambas suites. Las pruebas de integración que requieren MongoDB se omiten si no defines `TEST_MONGO_URI`.

GitHub Actions (`.github/workflows/ci.yml`) ejecuta en cada push a `main` o `develop` y en cada pull request:

```text
npm ci → npm run build → smoke test de producción → npm audit --audit-level=high → npm run test:coverage → npm run test:e2e
```

---

## Autor

Fátima Ávila Mendoza — Lead Developer & UI/UX Designer.
