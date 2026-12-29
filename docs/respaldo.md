# Respaldo de AgroSafe en Cloudflare R2

Cada noche, GitHub Actions copia a Cloudflare R2:

| Qué | Dónde en R2 | Cuánto se guarda |
|---|---|---|
| Base de datos (volcado `pg_dump`, PostgreSQL 17) | `base/base-AAAA-MM-DD.dump` | 30 días |
| Archivos de Supabase Storage (fotos, diapositivas, evidencias) | `archivos/` | Todos. Lo que se quite de la plataforma se queda en R2 |

La tarea es `.github/workflows/respaldo-r2.yml`. Corre a las 03:00 (hora de Colombia) y también se puede lanzar a mano.

Mientras no estén los secretos, la tarea termina sin hacer nada y avisa que falta configuración. No da error.

## 1. Crear el bucket y la llave en Cloudflare

1. En el panel de Cloudflare, abra **R2 Object Storage** y cree un bucket, por ejemplo `agrosafe-respaldo`. Déjelo privado.
2. En R2, vaya a **Manage API tokens** y cree un token con permiso **Object Read & Write**, limitado a ese bucket.
3. Guarde el **Access Key ID** y el **Secret Access Key** que muestra Cloudflare. El secreto solo se muestra una vez.
4. Anote el **Account ID** (aparece en la página principal de R2).

## 2. Obtener la cadena de conexión de la base

En Supabase, abra el proyecto, pulse **Connect** y copie la cadena **Session pooler** (la que termina en el puerto 5432). Es la única que funciona desde GitHub, porque los servidores de GitHub no usan IPv6.

La cadena lleva la contraseña de la base. No la pegue en el chat ni en un archivo del repositorio.

## 3. Guardar los secretos en GitHub

En el repositorio, vaya a **Settings → Secrets and variables → Actions → New repository secret** y cree estos siete:

| Nombre | Valor |
|---|---|
| `SUPABASE_URL` | La URL del proyecto de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | La llave de servicio de Supabase (la misma de Vercel) |
| `SUPABASE_DB_URL` | La cadena Session pooler del paso 2 |
| `R2_ACCOUNT_ID` | El Account ID de Cloudflare |
| `R2_ACCESS_KEY_ID` | La llave del paso 1 |
| `R2_SECRET_ACCESS_KEY` | El secreto del paso 1 |
| `R2_BUCKET` | El nombre del bucket, por ejemplo `agrosafe-respaldo` |

## 4. Probar

1. En GitHub, abra la pestaña **Actions**, elija **Respaldo diario a Cloudflare R2** y pulse **Run workflow**.
2. Si termina en verde, revise en R2 que existan `base/base-AAAA-MM-DD.dump` y la carpeta `archivos/`.
3. Si falla, abra el paso que falló. Los errores indican qué secreto o qué paso revisar.

## Restaurar

Restaure siempre en una base **nueva**, nunca encima de la de producción. Lo ideal es un proyecto de Supabase vacío.

**Base de datos.** Descargue el volcado de R2 (por ejemplo con el cliente de AWS, usando el endpoint de R2) y restaúrelo:

```powershell
docker run --rm -v "${PWD}:/salida" postgres:17 sh -c 'pg_restore --no-owner --no-privileges --clean --if-exists --dbname "$DESTINO_URL" /salida/base-2026-12-29.dump'
```

Pase `DESTINO_URL` como variable de entorno, no escrita en la línea de comandos, para que la contraseña no quede en el historial.

**Archivos.** Descargue la carpeta `archivos/` con el cliente de AWS apuntando al endpoint de R2:

```powershell
aws s3 sync s3://agrosafe-respaldo/archivos ./archivos-restaurados --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com
```

Después hay que subirlos de nuevo a Supabase Storage, balde por balde. Eso todavía no está automatizado.

## Límites conocidos

- De cada archivo de Storage se guarda solo la **última versión**. Si una foto se reemplaza, la anterior no queda en el respaldo.
- Los volcados viejos de la base se quitan a los 30 días. Los archivos no se quitan nunca, así que el espacio crece con cada archivo nuevo. Hoy el total es de unos 60 MB, dentro de los 10 GB gratis de R2.
- GitHub puede pausar las tareas programadas de un repositorio sin actividad durante mucho tiempo. Si el respaldo deja de aparecer en **Actions**, lance la tarea a mano y revise.
- Cloudflare R2 cobra por almacenamiento por encima de 10 GB y por operaciones por encima del mínimo gratuito. Revise el consumo en el panel de R2 de vez en cuando.
