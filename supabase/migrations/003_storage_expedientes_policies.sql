-- Bucket privado para expedientes. Los archivos se operan desde el backend
-- con service_role; los usuarios finales acceden mediante URLs firmadas.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'expedientes-semapach',
  'expedientes-semapach',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Usuarios autenticados pueden subir expedientes" ON storage.objects;
DROP POLICY IF EXISTS "Usuarios autenticados pueden ver expedientes" ON storage.objects;
DROP POLICY IF EXISTS "Solo administradores eliminan expedientes" ON storage.objects;
DROP POLICY IF EXISTS "backend service role manages SEMAPACH documents" ON storage.objects;
CREATE POLICY "backend service role manages SEMAPACH documents"
ON storage.objects
FOR ALL
TO service_role
USING (bucket_id = 'expedientes-semapach')
WITH CHECK (bucket_id = 'expedientes-semapach');
