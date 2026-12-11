# Sistema de Gestión Documentaria SEMAPACH

Arquitectura full-stack TypeScript separada en `backend` y `frontend`.

## Inicio rápido

```bash
cd backend
npm install
cp .env.example .env
npx prisma generate
npm run dev
```

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## AWS y servicios externos

Configure PostgreSQL RDS, AWS S3, credenciales AWS y una clave de Google Gemini en los archivos `.env`.

