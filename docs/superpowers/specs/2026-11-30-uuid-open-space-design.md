# Diseño: UUID público para Open Space (#265)

- Fecha: 2026/11/30
- Issue: [#265](https://github.com/10Pines/smart-open-space/issues/265) "Hash IDs for Open Spaces"
- Estado: diseño aprobado e implementado en esta rama

## Objetivo

Que un Open Space no se pueda encontrar adivinando su URL. Hoy el ID es un `Long` autoincremental (`/os/3`) y casi toda la API es pública (`GET /**`), así que el ID es lo único que protege un Open Space.

## Decisiones

1. **Columna `uuid` pública, PK `Long` interna.** Se agrega `open_space.uuid` (UUID v4 aleatorio, único, `not null`). La PK y sus claves foráneas (9 restricciones en 7 tablas) no se tocan.
2. **Los links numéricos viejos dejan de funcionar.** Es la única forma de cerrar la enumeración. Se aceptan los links ya repartidos rotos.
3. **El `Long` no sale del back para Open Space.** DTOs, rutas y mensajes de socket usan el UUID.
4. **Alcance: solo `OpenSpace`.** Talks, usuarios y la autorización de endpoints quedan fuera (issues #631, #632 y #633).

## Alternativas descartadas

- **PK a UUID (como el ADR 001):** obliga a migrar las claves foráneas (9 restricciones en 7 tablas) y las secuencias sobre datos de producción. Riesgo alto para el mismo resultado de seguridad.
- **Hash determinístico del ID (ejemplo de la issue):** `sha256("3")` se enumera probando 1, 2, 3…

## Cambios

### Base de datos
- `V1_24__open_space_uuid.sql`: agrega la columna `uuid`, la completa para las filas existentes con un valor aleatorio, la pone `not null` y crea el índice único.
- `U1_24__open_space_uuid.sql`: la quita.
- Flyway está deshabilitado en los tests (`spring.flyway.enabled=false`), así que la migración solo se ejerce contra PostgreSQL con `flywayMigrate`. Hay que probarla ahí.

### Back
- `OpenSpace`: `uuid: UUID` generado al crear la entidad. `OpenSpaceRepository.findByUuid`.
- `OpenSpaceController` y `TalkController`: los parámetros del Open Space (`id`, `osID`, `openSpaceID`, `openSpaceId`) pasan a `UUID`.
- `OpenSpaceResponseDTO`: `id` pasa a ser el UUID.
- Servicios: reciben el UUID y lo resuelven a la entidad en un solo punto.
- Sockets (`AbstractSocket`): hoy el cliente envía el ID como número (`asLong()`) y la sesión se guarda como `Long`. Pasa a texto con UUID, con el mapa de sesiones por UUID, y un mensaje inválido no debe tirar la conexión.
- `PublicEndpointsConfig`: los patrones con `*` siguen valiendo para un UUID.

### Front
- Los IDs de Open Space son strings opacos: las rutas `/os/:id/...` casi no cambian.
- Revisar conversiones numéricas, el mensaje que se manda por socket, los tests y los E2E (fixtures con ID numérico).

### Documentación
- ADR 004 con la decisión, las alternativas y las limitaciones. Entrada en `docs/README.md`.

## Despliegue

Back y front salen juntos. Un front viejo contra el back nuevo manda un número y recibe 400.

## Pruebas

- Back: el repositorio resuelve por UUID, el controller responde 404 a un UUID inexistente y 400 a un ID numérico (hay que verificar cómo lo mapea `ExceptionHandler.kt`), y el socket ignora un mensaje malformado.
- Back: dos Open Spaces creados reciben UUID distintos.
- Migración: `flywayMigrate` sobre una base con datos existentes, y `U1_24` revierte.
- Front: tests con IDs en formato UUID.
- E2E de Playwright completos.

## Limitaciones conocidas

El UUID pasa a ser un secreto compartido, pero no hay autorización real detrás: ver #631 (endpoints sin autenticación), #632 (`GET /talk/{id}` enumerable) y #633 (`GET /openSpace/user/{userID}`).
