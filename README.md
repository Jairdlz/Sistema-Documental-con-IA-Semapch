# Sistema de Gestión Documentaria SEMAPACH

Arquitectura full-stack TypeScript separada en `backend` y `frontend`.

## Inicio rápido

Requiere Node.js 20 o superior y credenciales de un proyecto Supabase. Copie los ejemplos y
reemplace los marcadores localmente; no pegue claves reales en el repositorio ni en el chat.

En PowerShell, desde la raíz:

```bash
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
Set-Location backend
npm install
npx prisma generate
npm run prisma:db:push
npm run prisma:seed
npm run dev
```

```bash
Set-Location frontend
npm install
npm run dev
```

Abra `http://localhost:3000`. El backend queda en `http://localhost:4000`.

## Variables Supabase

- En `backend\.env`, configure `DATABASE_URL` con el Transaction Pooler (puerto `6543`) y
  `DIRECT_URL` con Session Mode (puerto `5432`), copiadas desde **Supabase → Connect**; añada
  `SUPABASE_URL` y la clave JWT heredada `service_role` en `SUPABASE_SERVICE_ROLE_KEY`, desde
  **Project Settings → API Keys → Legacy API Keys**. Este backend usa `auth.admin.createUser`,
  que requiere un Bearer JWT válido; no lo reemplaces por la nueva clave `sb_secret_...` en esta
  variable. Configure también `SEED_USER_PASSWORD` como una contraseña de desarrollo segura
  (12 o más caracteres). No uses una clave `anon`/`sb_publishable_...` en el backend.
- En `frontend\.env.local`, configure `NEXT_PUBLIC_SUPABASE_URL` y la clave pública
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (`sb_publishable_...`) o
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`).
- Next.js usa `@supabase/ssr` para guardar y refrescar la sesión en cookies `HttpOnly`, `Secure`
  en producción y `SameSite=Lax`; el middleware verifica las rutas `/dashboard/*`. El navegador
  nunca recibe el token: `/api/backend/*` actúa como proxy servidor-servidor e inyecta el Bearer
  token antes de que Express valide cada endpoint protegido. Configure `BACKEND_API_URL` como la
  URL base del backend (por ejemplo, `http://localhost:4000/api`) en el entorno del servidor
  Next.js; `NEXT_PUBLIC_API_URL` se conserva como alternativa de desarrollo.
- La interfaz inicia sesión a través del Route Handler Next.js `/api/auth/login`; Supabase Auth
  conserva sus propias protecciones y límites de intentos. El endpoint heredado
  `POST /api/auth/login` de Express tiene un limitador de cinco intentos por IP cada 15 minutos,
  pero no procesa el login de la interfaz.
- Para ejecutar la clasificación IA, configure `GEMINI_API_KEY` en el backend.
- Para importar la muestra de tesis, configure `TESIS_DATA_DIR` con la ruta privada que contiene
  el catálogo JSON, el CSV y la carpeta de PDF de prueba. Los archivos de la muestra no se versionan.
- Después de `npm run prisma:db:push`, ejecute
  `supabase\migrations\001_semapach_rls.sql` y
  `supabase\migrations\002_solicitudes_acceso_rls.sql` y
  `supabase\migrations\003_storage_expedientes_policies.sql` desde el SQL Editor de Supabase para
  aplicar RLS y asegurar el bucket privado. `supabase\01_supabase_storage_y_rls.sql` es la copia
  segura del script de soporte y ofrece la misma configuración de Storage; no es necesario ejecutar
  ambas versiones.

`npm run prisma:db:push` crea/actualiza el esquema y `npm run prisma:seed` sincroniza las áreas,
categorías TUPA y cuatro cuentas de prueba con Supabase Auth y la tabla `usuarios`. El seed asigna
la contraseña indicada por `SEED_USER_PASSWORD` a esas cuentas cada vez que se ejecuta.

Para cargar o reiniciar la muestra de 32 expedientes después del seed inicial, ejecuta desde `backend`:

```powershell
npm run prisma:seed-tesis -- "C:\ruta\semapach_datos_tesis"
```

El script lee `02_catalogo_tupa_semapach.json`, `03_muestra_32_expedientes_semapach.csv` y los tres
PDF de `04_solicitudes_prueba_pdf`. El botón **Importar Muestra de 32 Expedientes** del panel ADMIN
ejecuta el mismo importador mediante `POST /api/admin/importar-muestra`. El reinicio solo reemplaza
expedientes cuyo análisis está marcado como muestra; ante un código real coincidente aborta sin
modificar registros. Requiere el bucket privado, las seis categorías y los usuarios base de Mesa de
Partes y Área Técnica.

El endpoint `GET /api/expedientes/:id/signed-url` entrega URLs firmadas válidas por 15 minutos. La
validación documental se comparte entre MESA_PARTES y ADMIN. Área Técnica envía los informes a
**pendiente de aprobación** y Gerencia realiza el cierre final como `ATENDIDO`.

El semáforo TUPA excluye sábados y domingos; los días festivos no se descuentan porque todavía no
hay un calendario oficial de feriados configurado. Verde indica más de 3 días hábiles restantes,
ámbar 0-3 y rojo un plazo vencido.

## Expedientes, IA y reportes

- Mesa de Partes registra desde el formulario `multipart/form-data` (`documento`, campos del
  solicitante y `folios`) mediante `POST /api/ia/analizar-documento`. Se permiten PDF/JPG/PNG de
  hasta 10 MB. El backend verifica la firma del archivo, lo carga al bucket privado
  `expedientes-semapach`, analiza con Gemini y guarda el expediente, la sugerencia y el historial.
- La clasificación es una sugerencia: Mesa de Partes la confirma o corrige con
  `PATCH /api/expedientes/:id/validar-ia`; el backend registra automáticamente si hubo corrección.
  El personal técnico adjunta informes con `POST /api/expedientes/:id/atender`; Gerencia aprueba
  con `PATCH /api/expedientes/:id/aprobar`. Los documentos se muestran con URLs firmadas temporales.
- `GET /api/expedientes` admite `page`, `limit`, `search`, `estado`, `areaId`, `desde` y `hasta`.
  El personal técnico solo consulta expedientes de su área. Gerencia consume
  `GET /api/reportes/dashboard` y puede exportar `excel`, `pdf` y `spss.csv`; además puede usar
  `POST /api/ia/asistente-consulta` con indicadores y registros autorizados como contexto.
- Administración cuenta con `GET /api/admin/resumen`, `/auditoria` y `/reportes`, además de CRUD
  de categorías en `/api/tupa` y gestión de usuarios en `/api/usuarios`.
- La clasificación Gemini carga el catálogo vigente de PostgreSQL en cada análisis. El copiloto
  obtiene métricas agregadas y expedientes recientes desde la base, con filtro por área para Área
  Técnica.

El despliegue de producción usa Vercel para el frontend Next.js y Render para el backend Express.
La configuración de Render está en `render.yaml`; GitHub Actions construye el backend y despliega
ambos servicios al hacer push a `main` o `master`. Configura primero los servicios y secretos
indicados en [DEPLOY_Y_SECRETOS.md](./DEPLOY_Y_SECRETOS.md). GitHub Pages no puede ejecutar esta
aplicación porque no admite el middleware, Route Handlers ni el backend dinámico de Next.js.
No publiques el dataset de personas ni claves reales.

Después de actualizar el código, regenera el cliente y aplica el cambio de esquema en tu proyecto
Supabase desde la carpeta `backend`:

```powershell
npm run prisma:generate
npm run prisma:db:push
```

La ejecución de `db:push` y la aplicación de migraciones contra Supabase deben hacerse desde tu
entorno con las credenciales locales configuradas. No se ejecutan automáticamente al iniciar el
servidor.

## Solicitudes de acceso

El formulario público del login consulta `GET /api/public/areas` y envía solicitudes a
`POST /api/public/solicitudes-acceso` (límite de tres solicitudes por IP cada 15 minutos).
Un administrador autenticado puede revisar `GET /api/admin/solicitudes` y aprobar o rechazar
cada solicitud. Al aprobar, se crea el usuario en Supabase Auth y en `usuarios`; la contraseña
temporal se devuelve una sola vez en la respuesta del panel.

El directorio ADMIN está disponible en `GET/POST /api/admin/usuarios`. Al listar, el backend
sincroniza primero cuentas de Supabase Auth sin perfil Prisma, evita re-vincular correos que ya
pertenecen a otro `authUserId` y luego devuelve el directorio actualizado. Los roles para cuentas
sin perfil se toman de `app_metadata.rol` (metadatos controlados por servidor); si no está definido,
se infieren del correo. No uses `user_metadata.rol` para asignar permisos: ese campo puede ser
modificado por el propio usuario desde una sesión de Auth.

El panel ADMIN carga su información inicial desde `GET /api/admin/dashboard-data`, que reúne
resumen, usuarios sincronizados, solicitudes pendientes, categorías TUPA, áreas y auditoría en
una respuesta. El endpoint reintenta una sola vez, tras 500 ms, ante errores Prisma `P1001` o
`P1017`.

