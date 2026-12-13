# Despliegue seguro y gestión de secretos

## Reglas del repositorio

- No guardes `.env`, `.env.local`, credenciales, claves privadas ni datos personales de la muestra en Git.
- Los archivos `.env.example` contienen solo nombres y valores de ejemplo; nunca los reemplaces con valores reales.
- El CSV de la muestra incluye identificadores y nombres. Mantenlo fuera del repositorio y limita el acceso a la carpeta que lo contiene.
- La clave `SUPABASE_SERVICE_ROLE_KEY` y `GEMINI_API_KEY` son secretos de servidor. No deben llevar el prefijo `NEXT_PUBLIC_` ni enviarse al navegador.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` es una clave publicable, pero debe usarse con RLS correcta; no sustituye a la clave `service_role`.

## GitHub Actions

1. En GitHub, abre **Settings → Secrets and variables → Actions**.
2. Guarda allí solo secretos requeridos por los workflows, como `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `GEMINI_API_KEY`.
3. En los workflows, léelos mediante `${{ secrets.NOMBRE }}`. No los imprimas con `echo`, no los incluyas como argumentos visibles y evita activar `set -x`.
4. Usa entornos protegidos y aprobaciones para despliegues de producción. No copies valores a archivos versionados.

## Vercel (frontend Next.js)

Configura las variables en **Project → Settings → Environment Variables**:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (clave publicable)
- `BACKEND_API_URL` (URL HTTPS del backend y prefijo API)
- `NEXT_PUBLIC_API_URL` solo si se necesita el fallback documentado para desarrollo

Las variables `NEXT_PUBLIC_*` se incorporan al bundle del navegador y no son secretas. No configures allí `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` ni `GEMINI_API_KEY`. El frontend usa Route Handlers para reenviar las peticiones autenticadas al backend.

## Render o Railway (backend Express)

Configura las variables en el panel privado del servicio:

- `NODE_ENV=production` y `PORT` según el proveedor
- `DATABASE_URL` (pooler) y `DIRECT_URL` (conexión directa)
- `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (JWT `service_role` requerido por este backend)
- `GEMINI_API_KEY`
- `FRONTEND_ORIGIN` con el origen HTTPS exacto del frontend
- `TESIS_DATA_DIR` solo si se habilita el seed o la importación de muestra

Si habilitas la importación de muestra en producción, monta los archivos fuera de la imagen/repositorio en un volumen privado, asigna permisos mínimos al proceso y apunta `TESIS_DATA_DIR` a esa carpeta. El endpoint de importación está restringido al rol `ADMIN`. No uses el dataset de personas en una instancia pública de pruebas sin autorización y controles de acceso.

El seed inicial también puede requerir `SEED_USER_PASSWORD`; úsala solo durante la inicialización, guárdala en el gestor de secretos y cámbiala/elíminala al terminar.

## Por qué no usar GitHub Pages

GitHub Pages sirve contenido estático. No ejecuta los Route Handlers de Next.js, Express, Prisma ni las llamadas privadas a Supabase/Gemini. Publicar secretos o conectar el navegador directamente con una clave administrativa expondría credenciales y datos. Usa Pages solo para documentación estática, nunca para este sistema full-stack.

## Incidente de exposición

Si una clave real se comprometió, quitarla del último commit no basta: revócala y rótala en Supabase/Gemini, actualiza el gestor de secretos y revisa los logs de acceso antes de desplegar de nuevo.
