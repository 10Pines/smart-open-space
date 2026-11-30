# [ADR 004] UUID público para Open Space

- Fecha de ultima actualización: 2026/11/30
- Autor: Nahuel Garbezza
- Participantes: Nahuel Garbezza
- Fecha de decisión: 2026/11/30

----

En el contexto de la issue [#265](https://github.com/10Pines/smart-open-space/issues/265) ("Hash IDs for Open Spaces"), decidimos agregar a `OpenSpace` una columna `uuid` (UUID v4 aleatorio, único) y usarla como único identificador hacia afuera del back: rutas REST, DTO de respuesta, clave del caché de agenda y mensajes de WebSocket. La PK `Long` sigue existiendo, es interna y no sale del back.

Casi toda la API es pública (`GET /**` y varios `PUT`/`POST`), así que el ID es lo único que protege un Open Space: con un ID numérico autoincremental (`/os/3`) cualquiera puede recorrer los Open Spaces de a uno. Un UUID aleatorio no se puede predecir ni enumerar.

Descartamos cambiar la PK a UUID, aunque sería lo más coherente con el [ADR 001](/docs/adrs/001_id_nuevas_entidades_dominio.md): obliga a migrar las claves foráneas (9 restricciones en 7 tablas) hacia `open_space` y sus secuencias sobre datos de producción, con riesgo alto para el mismo resultado de seguridad. Descartamos también un hash determinístico del ID numérico (el ejemplo de la issue, `sha256("3")`): se enumera probando 1, 2, 3…

Aceptamos que los links numéricos ya repartidos (`/os/<número>`) dejen de funcionar, porque mantenerlos dejaría esos Open Spaces enumerables.

La migración usa `gen_random_uuid()`, disponible sin extensión desde PostgreSQL 13.

## Limitaciones

El UUID pasa a ser un secreto compartido (el link), pero no hay autorización real detrás. Quedan abiertas:

- [#631](https://github.com/10Pines/smart-open-space/issues/631): endpoints de `/openSpace` y `/talk` accesibles sin autenticación.
- [#632](https://github.com/10Pines/smart-open-space/issues/632): `GET /talk/{talkID}` público con ID numérico secuencial.
- [#633](https://github.com/10Pines/smart-open-space/issues/633): `GET /openSpace/user/{userID}` sin autenticación.
- Al ser un secreto compartido, el UUID también aparece en los logs de la aplicación (`@LoggingInputExecution` y logs de servicios, que se envían al appender de email, Loki y New Relic). Es aceptable mientras #631, #632 y #633 sigan abiertas.
