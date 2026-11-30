# UUID público para Open Space Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un Open Space se identifique hacia afuera por un UUID aleatorio y no por su ID numérico autoincremental, para que no se pueda encontrar adivinando la URL (#265).

**Architecture:** `open_space` gana una columna `uuid` única y aleatoria; la PK `Long` y sus 9 claves foráneas no se tocan. Todo lo que cruza la frontera del back (rutas REST, DTO de respuesta, clave del caché, mensajes de WebSocket) usa el UUID. Los servicios reciben el UUID y lo resuelven a la entidad en un solo punto (`findByUuid`); las consultas internas siguen usando el `Long`.

**Tech Stack:** Kotlin 2.4 / Spring Boot 4.1 / Hibernate 7 / Flyway / PostgreSQL (prod) y H2 con `ddl-auto=create-drop` (tests) / JUnit 5 / React 19 + Vitest / Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-uuid-open-space-design.md`

## Global Constraints

- Los links numéricos viejos (`/os/3`, `GET /openSpace/3`) dejan de funcionar; no hay compatibilidad hacia atrás.
- El `Long id` de `OpenSpace` no sale del back: ni DTOs, ni rutas, ni mensajes de socket, ni clave de caché.
- Alcance: solo `OpenSpace`. IDs de talks, usuarios y la autorización de endpoints quedan fuera (issues #631, #632, #633).
- Migraciones siempre en par: `V1_24__*.sql` y `U1_24__*.sql` en `back/src/main/resources/db/migration/`.
- Comandos de Gradle desde `back/` y siempre con `-x downloadNewrelic -x unzipAndSetUpNewrelic`.
- Los mensajes de commit van en español, con prefijo convencional (`feat(back):`, `test:`, `docs:`) y **sin** línea `Co-Authored-By` (regla del usuario en su `CLAUDE.md` global, que prevalece sobre cualquier otra instrucción de atribución).
- Rama de trabajo: `feat/265-uuid-open-space` (ya creada desde `origin/main`).
- No hacer `git push` ni abrir el PR sin confirmación del usuario (Task 6, último paso).

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `back/src/main/resources/db/migration/V1_24__open_space_uuid.sql` / `U1_24__open_space_uuid.sql` | Crear y revertir la columna `uuid` |
| `back/.../domain/OpenSpace.kt` | Campo `uuid` generado al crear la entidad |
| `back/.../persistence/OpenSpaceRepository.kt` | `findByUuid` |
| `back/.../services/OpenSpaceService.kt`, `QueueService.kt`, `TalkService.kt` | Reciben UUID y resuelven la entidad una vez |
| `back/.../controllers/OpenSpaceController.kt`, `TalkController.kt` | Parámetros de ruta `UUID` |
| `back/.../dto/response/OpenSpaceResponseDTO.kt`, `translators/OpenSpaceTranslator.kt` | `id` expone el UUID |
| `back/.../websockets/AbstractSocket.kt`, `ScheduleSocket.kt`, `QueueSocket.kt` | Sesiones por UUID y parseo robusto del mensaje |
| `front/e2e/open-space.spec.js` | Verifica que las URLs usan UUID |
| `docs/adrs/004_*.md`, `docs/README.md`, `back/CLAUDE.md` | Documentación |

`back/.../` abrevia `back/src/main/kotlin/com/sos/smartopenspace/`; los tests viven en `back/src/test/kotlin/com/sos/smartopenspace/`.

---

### Task 1: Columna `uuid`, entidad y repositorio

**Files:**
- Create: `back/src/main/resources/db/migration/V1_24__open_space_uuid.sql`
- Create: `back/src/main/resources/db/migration/U1_24__open_space_uuid.sql`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/domain/OpenSpace.kt` (constructor, junto a `val id: Long = 0`, y los imports)
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/persistence/OpenSpaceRepository.kt`
- Test: `back/src/test/kotlin/com/sos/smartopenspace/repositories/OpenSpaceRepositoryTest.kt`

**Interfaces:**
- Produces: `OpenSpace.uuid: UUID` (inmutable, único, generado con `UUID.randomUUID()`); `OpenSpaceRepository.findByUuid(uuid: UUID): Optional<OpenSpace>` (con el mismo `@EntityGraph` que `findById`).

- [ ] **Step 1: Escribir los tests que fallan**

En `OpenSpaceRepositoryTest.kt` agregar los imports `import org.junit.jupiter.api.Assertions.assertNotEquals`, `import org.junit.jupiter.api.Assertions.assertTrue` y `import java.util.UUID`, y estos tests antes de `private fun createOpenSpaceFor`:

```kotlin
  @Test
  fun `each open space gets a different uuid and can be found by it`() {
    val organizer = repoUser.save(aUser())
    val first = createOpenSpaceFor(organizer)
    val second = createOpenSpaceFor(organizer)

    assertNotEquals(first.uuid, second.uuid)
    assertEquals(first.id, repoOpenSpace.findByUuid(first.uuid).get().id)
    assertEquals(second.id, repoOpenSpace.findByUuid(second.uuid).get().id)
  }

  @Test
  fun `finding by an unknown uuid returns empty`() {
    assertTrue(repoOpenSpace.findByUuid(UUID.randomUUID()).isEmpty)
  }
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd back && ./gradlew test --tests "*OpenSpaceRepositoryTest" -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: FAIL de compilación (`Unresolved reference: uuid` / `findByUuid`).

- [ ] **Step 3: Implementar entidad, repositorio y migraciones**

En `OpenSpace.kt` agregar `import java.util.UUID` y reemplazar el último parámetro del constructor:

```kotlin
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
  val id: Long = 0,

  @field:Column(name = "uuid", nullable = false, unique = true, updatable = false)
  val uuid: UUID = UUID.randomUUID()
) {
```

En `OpenSpaceRepository.kt` agregar `import java.util.UUID` y, debajo de `findById`:

```kotlin
  @EntityGraph(attributePaths = ["assignedSlots.talk.reviews", "assignedSlots.talk.documents"])
  fun findByUuid(uuid: UUID): Optional<OpenSpace>
```

`V1_24__open_space_uuid.sql`:

```sql
ALTER TABLE open_space
    ADD COLUMN uuid UUID;

UPDATE open_space
SET uuid = gen_random_uuid();

ALTER TABLE open_space
    ALTER COLUMN uuid SET NOT NULL;

ALTER TABLE open_space
    ADD CONSTRAINT uc_openspace_uuid UNIQUE (uuid);
```

`U1_24__open_space_uuid.sql`:

```sql
ALTER TABLE open_space
    DROP COLUMN uuid;
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `cd back && ./gradlew test --tests "*OpenSpaceRepositoryTest" -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: PASS. Si H2 rechaza el nombre de columna `uuid`, renombrar la columna a `public_id` en la entidad y en ambas migraciones, y actualizar el spec.

- [ ] **Step 5: Verificar la migración contra PostgreSQL**

Los tests no ejecutan Flyway (`spring.flyway.enabled=false`), así que la migración real se prueba acá.

Run:
```bash
docker compose up db -d
export JDBC_DATABASE_URL=jdbc:postgresql://localhost:6543/sos JDBC_DATABASE_USERNAME=openminded JDBC_DATABASE_PASSWORD=openheart
cd back && ./gradlew flywayMigrate -x downloadNewrelic -x unzipAndSetUpNewrelic
docker compose exec db psql -U openminded -d sos -c "\d open_space" -c "select version()"
```
Expected: `flywayMigrate` aplica `1.24`; `\d open_space` muestra `uuid | uuid | not null` y la restricción `uc_openspace_uuid`.

Luego comprobar que el backfill da un valor distinto por fila, con una tabla descartable:
```bash
docker compose exec db psql -U openminded -d sos -c "
create table scratch_os (id bigserial primary key, name text);
insert into scratch_os (name) values ('a'),('b'),('c');
alter table scratch_os add column uuid uuid;
update scratch_os set uuid = gen_random_uuid();
alter table scratch_os alter column uuid set not null;
alter table scratch_os add constraint uc_scratch_uuid unique (uuid);
select count(distinct uuid) as distintos from scratch_os;
drop table scratch_os;"
```
Expected: `distintos = 3`. Anotar la versión de PostgreSQL que muestra `select version()`: `gen_random_uuid()` sin extensión requiere PostgreSQL 13 o superior, y hay que confirmar que producción cumple (va al PR).

- [ ] **Step 6: Commit**

```bash
git add back/src/main/resources/db/migration/V1_24__open_space_uuid.sql back/src/main/resources/db/migration/U1_24__open_space_uuid.sql back/src/main/kotlin/com/sos/smartopenspace/domain/OpenSpace.kt back/src/main/kotlin/com/sos/smartopenspace/persistence/OpenSpaceRepository.kt back/src/test/kotlin/com/sos/smartopenspace/repositories/OpenSpaceRepositoryTest.kt
git commit -m "feat(back): agregar uuid público a OpenSpace (#265)"
```

---

### Task 2: El back habla UUID (servicios, controllers, DTO y sockets)

Los servicios, controllers y sockets se cambian juntos porque comparten firmas: cambiar uno solo rompe la compilación de los otros.

**Files:**
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/services/OpenSpaceService.kt`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/services/QueueService.kt`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/services/TalkService.kt:44-45,83-86,171-172`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/controllers/OpenSpaceController.kt`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/controllers/TalkController.kt:62-65`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/dto/response/OpenSpaceResponseDTO.kt:9`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/translators/OpenSpaceTranslator.kt:8`
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/websockets/AbstractSocket.kt`, `ScheduleSocket.kt`, `QueueSocket.kt`
- Modify: `back/src/test/kotlin/com/sos/smartopenspace/sampler/OpenSpaceSampler.kt`
- Test: `back/src/test/kotlin/com/sos/smartopenspace/controllers/OpenSpaceControllerTest.kt`, `TalkControllerTest.kt`, `websockets/QueueSocketTest.kt`, `websockets/ScheduleSocketTest.kt`

**Interfaces:**
- Consumes: `OpenSpace.uuid` y `OpenSpaceRepository.findByUuid` (Task 1).
- Produces: `OpenSpaceService.findByUuid(uuid: UUID): OpenSpace` (reemplaza a `findById(id: Long)`); `findAssignedSlotsByUuid(uuid: UUID)` (reemplaza a `findAssignedSlotsById`); `QueueService.getQueueFromOpenSpaceUuid(uuid: UUID)` (reemplaza a `getQueueFromOpenSpaceId`); `AbstractSocket.getData(uuid: UUID)`; `OpenSpaceResponseDTO.id: UUID`. El resto de los métodos públicos de `OpenSpaceService`/`TalkService` mantienen el nombre y cambian el tipo del parámetro del Open Space de `Long` a `UUID`.

- [ ] **Step 1: Escribir los tests que fallan (controller)**

En `OpenSpaceControllerTest.kt` agregar el import `import java.util.UUID` y estos dos tests (por ejemplo antes de `private fun createOpenSpaceFor`):

```kotlin
  @Test
  fun `finding an open space by a numeric id returns bad request`() {
    mockMvc.perform(MockMvcRequestBuilders.get("/openSpace/3"))
      .andExpect(MockMvcResultMatchers.status().isBadRequest)
  }

  @Test
  fun `finding an open space by an unknown uuid returns not found`() {
    mockMvc.perform(MockMvcRequestBuilders.get("/openSpace/${UUID.randomUUID()}"))
      .andExpect(MockMvcResultMatchers.status().isNotFound)
  }
```

En el test que crea un Open Space por `POST` y lo lee con `GET` (cerca de la línea 54), cambiar la lectura del id para que sea el UUID:

```kotlin
    val id = JsonPath.read<String>(entityResponse.contentAsString, "$.id")
    UUID.fromString(id)
```

- [ ] **Step 2: Ejecutar y verificar que fallan**

Run: `cd back && ./gradlew test --tests "*OpenSpaceControllerTest" -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: FAIL. `GET /openSpace/3` hoy responde 404 (no 400), el UUID desconocido responde 400 (no 404) y `$.id` es un número.

- [ ] **Step 3: Cambiar el DTO y el translator**

`OpenSpaceResponseDTO.kt`: agregar `import java.util.UUID` y cambiar `val id: Long,` por `val id: UUID,`.

`OpenSpaceTranslator.kt` línea 8: `id = domain.id,` pasa a `id = domain.uuid,`.

- [ ] **Step 4: Cambiar `OpenSpaceService`**

Agregar `import java.util.UUID` y aplicar estos cambios (el resto del archivo no cambia):

```kotlin
  fun update(
    userID: Long,
    openSpaceID: UUID,
    openSpaceRequestDTO: OpenSpaceRequestDTO
  ): OpenSpace {
    val openSpace = findByUuid(openSpaceID)
    val user = findUser(userID)
    checkOwnershipOpenSpace(user, openSpace)
    val deletedTracks = updatableItemCollectionService.getDeletedItems(
      openSpaceRequestDTO.tracks,
      openSpace.tracks
    )
    val talksWithoutTrack =
      talkRepository.findByOpenSpaceIdAndTrackIds(
        openSpace.id,
        deletedTracks.map { it.id })
        ?: emptyList()
```
(las líneas siguientes de `update` quedan igual)

```kotlin
  fun delete(userID: Long, openSpaceID: UUID): UUID {
    val user = findUser(userID)
    val openSpace = findByUuid(openSpaceID)

    user.checkOwnershipOf(openSpace)
    openSpaceRepository.delete(openSpace)
    LOGGER.info("Success delete OpenSpace: $openSpace")
    return openSpace.uuid
  }

  @Transactional(readOnly = true)
  fun findAllByUser(userID: Long) =
    openSpaceRepository.findAllByOrganizerId(userID)

  @Transactional(readOnly = true)
  fun findByUuid(uuid: UUID): OpenSpace =
    openSpaceRepository.findByUuid(uuid)
      .orElseThrow { OpenSpaceNotFoundException() }
```

```kotlin
  @Transactional(readOnly = true)
  fun findTalks(uuid: UUID) =
    talkRepository.findAllByOpenSpaceIdOrderedByVotes(findByUuid(uuid).id)
      .mapNotNull { it }

  fun createTalk(
    userID: Long,
    osID: UUID,
    createTalkRequestDTO: CreateTalkRequestDTO
  ): Talk {
    val user = findUser(userID)
    val talk = createTalkFrom(createTalkRequestDTO, user = user)
    findByUuid(osID).addTalk(talk)
    return talk
  }

  @Transactional(readOnly = true)
  fun findTalksOfUserInOpenSpace(userID: Long, openSpaceId: UUID): List<Talk> {
    val openSpace = findByUuid(openSpaceId)
    val user = findUser(userID)
    return openSpace.getUserTalks(user)
  }

  @Transactional(readOnly = true)
  @Cacheable(
    SCHEDULE_CACHE_NAME,
    key = "#uuid",
    unless = "#result == null or #result.isEmpty()"
  )
  fun findAssignedSlotsByUuid(uuid: UUID): List<AssignedSlotResponseDTO> {
    LOGGER.info("No hit cache $SCHEDULE_CACHE_NAME for findAssignedSlotsByUuid with OpenSpace uuid=$uuid")
    return findByUuid(uuid).assignedSlots.map {
      AssignedSlotTranslator.translateFrom(it)
    }
  }

  fun activateQueue(userID: Long, osID: UUID) =
    findByUuid(osID).activeQueue(findUser(userID))

  fun finishQueue(userID: Long, osID: UUID) =
    findByUuid(osID).finishQueuing(findUser(userID))
```

Y en los tres `toggle*` y en `deleteTalk` cambiar el tipo del parámetro y la búsqueda:

```kotlin
  fun toggleCallForPapers(openSpaceId: UUID, userID: Long): OpenSpace {
    val openSpace = findByUuid(openSpaceId)
    val user = findUser(userID)
    openSpace.toggleCallForPapers(user)
    return openSpace
  }

  fun toggleVoting(openSpaceId: UUID, userID: Long): OpenSpace {
    val openSpace = findByUuid(openSpaceId)
    val user = findUser(userID)
    openSpace.toggleVoting(user)
    return openSpace
  }

  fun toggleShowSpeakerName(openSpaceId: UUID, userID: Long): OpenSpace {
    val openSpace = findByUuid(openSpaceId)
    val user = findUser(userID)
    openSpace.toggleShowSpeakerName(user)
    return openSpace
  }
```

```kotlin
  @Transactional
  fun deleteTalk(talkID: Long, openSpaceID: UUID, userID: Long): Talk {
    val openSpace = findByUuid(openSpaceID)
```
(el resto de `deleteTalk` queda igual)

- [ ] **Step 5: Cambiar `QueueService` y `TalkService`**

`QueueService.kt` completo:

```kotlin
package com.sos.smartopenspace.services

import com.sos.smartopenspace.domain.OpenSpace
import com.sos.smartopenspace.domain.OpenSpaceNotFoundException
import com.sos.smartopenspace.dto.response.TalkResponseDTO
import com.sos.smartopenspace.persistence.OpenSpaceRepository
import com.sos.smartopenspace.translators.TalkTranslator
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.util.UUID

@Service
class QueueService(
  private val openSpaceRepository: OpenSpaceRepository,
) {

  @Transactional(readOnly = true)
  fun getQueueFromOpenSpaceUuid(uuid: UUID): List<TalkResponseDTO> =
    findByUuid(uuid).queue.map { TalkTranslator.translateFrom(it) }

  @Transactional(readOnly = true)
  fun getQueueFromOpenSpace(os: OpenSpace): List<TalkResponseDTO> =
    os.queue.map { TalkTranslator.translateFrom(it) }

  private fun findByUuid(uuid: UUID) =
    openSpaceRepository.findByUuid(uuid).orElseThrow { OpenSpaceNotFoundException() }
}
```

`TalkService.kt`: agregar `import java.util.UUID` y cambiar

```kotlin
  private fun findOpenSpace(uuid: UUID) =
    openSpaceRepository.findByUuid(uuid).orElseThrow { OpenSpaceNotFoundException() }
```
```kotlin
  fun nextTalk(userID: Long, osID: UUID): OpenSpace {
    val openSpace = findOpenSpace(osID).nextTalk(findUser(userID))
```
```kotlin
  private fun evictScheduleCache(openSpaceUuid: UUID) {
    cacheManager.getCache(SCHEDULE_CACHE_NAME)?.evictIfPresent(openSpaceUuid)
```
y en `scheduleTalk` y `exchangeTalk` reemplazar `evictScheduleCache(openSpace.id)` por `evictScheduleCache(openSpace.uuid)` (líneas 70 y 78). Si `findOpenSpace` se usa en otro lugar de `TalkService`, el compilador lo marca en el siguiente paso.

- [ ] **Step 6: Cambiar los controllers**

En `OpenSpaceController.kt` agregar `import java.util.UUID` y cambiar el tipo de los parámetros de ruta del Open Space (los de usuario y charla siguen en `Long`). Los nombres `openSpaceID`, `osID`, `openSpaceId` e `id` solo se usan para Open Spaces en este controller, así que alcanza con:

```bash
cd back/src/main/kotlin/com/sos/smartopenspace/controllers
sed -i '' -E 's/@PathVariable (openSpaceID|osID|openSpaceId|id): Long/@PathVariable \1: UUID/g' OpenSpaceController.kt
grep -n "@PathVariable.*Long" OpenSpaceController.kt
```
El `grep` final debe listar solo parámetros `userID` y `talkID`. Después reemplazar el cuerpo de los dos endpoints que llaman a métodos renombrados:

```kotlin
  @GetMapping("/{id}")
  @LoggingInputExecution
  fun findById(@PathVariable id: UUID) =
    OpenSpaceTranslator.translateFrom(openSpaceService.findByUuid(id))
```
```kotlin
  @GetMapping("/assignedSlots/{id}")
  @LoggingInputExecution
  fun findAssignedSlotsById(@PathVariable id: UUID) =
    openSpaceService.findAssignedSlotsByUuid(id)
```

En `TalkController.kt` agregar `import java.util.UUID` y:

```kotlin
  @PutMapping("/nextTalk/{userID}/{osID}")
  @LoggingInputExecution
  fun nextTalk(@PathVariable userID: Long, @PathVariable osID: UUID) =
    OpenSpaceTranslator.translateFrom(talkService.nextTalk(userID, osID))
```

- [ ] **Step 7: Cambiar los sockets**

`AbstractSocket.kt` completo (el parseo robusto del mensaje se agrega en la Task 3; acá solo cambian los tipos y se parsea el UUID de forma directa):

```kotlin
package com.sos.smartopenspace.websockets

import tools.jackson.databind.ObjectMapper
import com.sos.smartopenspace.domain.OpenSpace
import org.springframework.web.socket.CloseStatus
import org.springframework.web.socket.TextMessage
import org.springframework.web.socket.WebSocketSession
import org.springframework.web.socket.handler.TextWebSocketHandler
import java.util.UUID

abstract class AbstractSocket<T>(private val objectMapper: ObjectMapper) :
  TextWebSocketHandler() {
  private val sessionList = mutableMapOf<WebSocketSession, UUID>()

  override fun afterConnectionClosed(
    session: WebSocketSession,
    status: CloseStatus
  ) {
    sessionList -= session
  }

  abstract fun getData(uuid: UUID): T

  abstract fun getData(os: OpenSpace): T

  override fun handleTextMessage(
    session: WebSocketSession,
    message: TextMessage
  ) {
    val uuid = UUID.fromString(message.payload.trim())
    sessionList[session] = uuid
    emit(session, getData(uuid))
  }

  fun sendFor(os: OpenSpace) {
    val data = getData(os)
    sessionList.filterValues { it == os.uuid }.keys.forEach { emit(it, data) }
  }

  private fun emit(session: WebSocketSession, data: T) =
    session.sendMessage(TextMessage(objectMapper.writeValueAsString(data)))
}
```

`ScheduleSocket.kt`: agregar `import java.util.UUID` y `override fun getData(uuid: UUID) = openSpaceService.findAssignedSlotsByUuid(uuid)`.
`QueueSocket.kt`: agregar `import java.util.UUID` y `override fun getData(uuid: UUID) = queueService.getQueueFromOpenSpaceUuid(uuid)`.

- [ ] **Step 8: Adaptar el sampler y los tests existentes**

`sampler/OpenSpaceSampler.kt`: agregar `import java.util.UUID`, el parámetro `uuid: UUID = UUID.randomUUID(),` después de `id: Long = 0L,` y `uuid = uuid,` después de `id = id,` en la construcción de `OpenSpace`.

En `OpenSpaceControllerTest.kt` y `TalkControllerTest.kt`, las URLs que interpolan el ID de un Open Space deben usar el UUID:
```bash
cd back/src/test/kotlin/com/sos/smartopenspace/controllers
sed -i '' 's/\${anOpenSpace\.id}/${anOpenSpace.uuid}/g' OpenSpaceControllerTest.kt TalkControllerTest.kt
grep -n '\.id}' OpenSpaceControllerTest.kt TalkControllerTest.kt
```
El `grep` final lista las interpolaciones que quedan con `.id`: revisar una por una y confirmar que son IDs de usuario (`user.id`, `organizer.id`, `otherUser.id`) o de charla (`aTalk.id`), nunca de un Open Space (otros nombres de variable posibles: `openSpace.id`, `os.id`).

En `QueueSocketTest.kt` y `ScheduleSocketTest.kt` (ambos declaran `val openSpaceId = 15L`): agregar `import java.util.UUID` a cada uno y ejecutar

```bash
cd back/src/test/kotlin/com/sos/smartopenspace/websockets
sed -i '' -e 's/val openSpaceId = 15L/val openSpaceId = UUID.randomUUID()/' -e 's/getData(openSpacePersisted\.id)/getData(openSpacePersisted.uuid)/g' QueueSocketTest.kt ScheduleSocketTest.kt
```

En `OpenSpaceRepositoryTest.kt` no hay que tocar `findById(openSpace.id)`: sigue siendo la API de `CrudRepository`.

- [ ] **Step 9: Compilar y buscar usos restantes del `Long`**

Run: `cd back && ./gradlew compileKotlin compileTestKotlin -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: compila. Cada error que aparezca es una llamada que todavía pasa un `Long` (o usa `findById`, `findAssignedSlotsById`, `getQueueFromOpenSpaceId`): corregirla con el UUID.

Después revisar que ningún DTO exponga el ID numérico del Open Space:
Run: `grep -rn -i "openSpace" back/src/main/kotlin/com/sos/smartopenspace/dto/response/ | grep -v OpenSpaceResponseDTO.kt`
Expected: sin campos `Long` que contengan el ID de un Open Space.

- [ ] **Step 10: Ejecutar toda la suite del back**

Run: `cd back && ./gradlew test -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: PASS, incluidos los dos tests nuevos del controller. Si falla algún test por una URL con un ID numérico de Open Space, ese test quedó sin adaptar (Step 8).

- [ ] **Step 11: Commit**

```bash
git add -A back
git commit -m "feat(back): identificar el Open Space por UUID en la API, el caché y los sockets (#265)"
```

---

### Task 3: Parseo robusto del mensaje del WebSocket

El front manda el ID tal cual (un `send(id)` con el string de la ruta, sin comillas JSON), y el back antes lo leía con `readTree(...).asLong()`. Un mensaje malformado no debe tirar la conexión.

**Files:**
- Modify: `back/src/main/kotlin/com/sos/smartopenspace/websockets/AbstractSocket.kt`
- Test: `back/src/test/kotlin/com/sos/smartopenspace/websockets/OpenSpaceUuidPayloadTest.kt`

**Interfaces:**
- Consumes: `AbstractSocket.handleTextMessage` de la Task 2.
- Produces: `internal fun parseOpenSpaceUuid(payload: String): UUID?` (top-level, en `AbstractSocket.kt`).

- [ ] **Step 1: Escribir el test que falla**

`OpenSpaceUuidPayloadTest.kt`:

```kotlin
package com.sos.smartopenspace.websockets

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test
import java.util.UUID

class OpenSpaceUuidPayloadTest {
  private val uuid = UUID.fromString("0b8a0a3e-5d1c-4c0e-9a57-3f1f5f9d2c11")

  @Test
  fun `parses a raw uuid`() {
    assertEquals(uuid, parseOpenSpaceUuid(uuid.toString()))
  }

  @Test
  fun `parses a uuid sent as a json string`() {
    assertEquals(uuid, parseOpenSpaceUuid("\"$uuid\""))
  }

  @Test
  fun `ignores surrounding whitespace`() {
    assertEquals(uuid, parseOpenSpaceUuid("  $uuid\n"))
  }

  @Test
  fun `returns null for a numeric id`() {
    assertNull(parseOpenSpaceUuid("3"))
  }

  @Test
  fun `returns null for garbage`() {
    assertNull(parseOpenSpaceUuid("not-a-uuid"))
  }
}
```

- [ ] **Step 2: Ejecutar y verificar que falla**

Run: `cd back && ./gradlew test --tests "*OpenSpaceUuidPayloadTest" -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: FAIL de compilación (`Unresolved reference: parseOpenSpaceUuid`).

- [ ] **Step 3: Implementar**

En `AbstractSocket.kt`, agregar al final del archivo:

```kotlin
internal fun parseOpenSpaceUuid(payload: String): UUID? =
  runCatching { UUID.fromString(payload.trim().removeSurrounding("\"")) }.getOrNull()
```

y reemplazar el cuerpo de `handleTextMessage` por:

```kotlin
  override fun handleTextMessage(
    session: WebSocketSession,
    message: TextMessage
  ) {
    val uuid = parseOpenSpaceUuid(message.payload) ?: return
    sessionList[session] = uuid
    emit(session, getData(uuid))
  }
```

- [ ] **Step 4: Ejecutar y verificar que pasa**

Run: `cd back && ./gradlew test --tests "*OpenSpaceUuidPayloadTest" --tests "*SocketTest" -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add back/src/main/kotlin/com/sos/smartopenspace/websockets/AbstractSocket.kt back/src/test/kotlin/com/sos/smartopenspace/websockets/OpenSpaceUuidPayloadTest.kt
git commit -m "feat(back): ignorar mensajes de socket que no traen un UUID válido (#265)"
```

---

### Task 4: Front y E2E con UUID

El front trata el ID del Open Space como un string opaco (`useParams().id` y `openSpace.id` del DTO), y no hay conversiones numéricas (`parseInt`, `Number`) sobre él. Lo único a agregar es una prueba E2E que ancle el comportamiento.

**Files:**
- Modify: `front/e2e/open-space.spec.js`

**Interfaces:**
- Consumes: el DTO del back con `id` como UUID (Task 2).

- [ ] **Step 1: Escribir el test E2E**

En `front/e2e/open-space.spec.js`, debajo de los imports agregar:

```js
const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
```

y, dentro de `test.describe('Open space (organizador)', ...)`, después del primer test:

```js
  test('el open space se identifica con un UUID y no con un número', async ({ page, openSpace }) => {
    expect(openSpace.id).toMatch(new RegExp(`^${UUID_PATTERN}$`));

    await page.goto('/');
    await page.getByText(openSpace.name).click();

    await expect(page).toHaveURL(new RegExp(`/os/${UUID_PATTERN}$`));
  });
```

- [ ] **Step 2: Ejecutar los tests del front y los E2E**

Run: `cd front && npm ci && npm test && npx playwright install chromium && npm run test:e2e`
Expected: Vitest PASS y los E2E PASS (los 35 previos más el nuevo). Los E2E levantan el back (H2) y el front por su cuenta.
Si algún E2E falla, leer el mensaje: los specs arman URLs con `openSpace.id` tomado de la respuesta del back, así que deberían seguir funcionando con UUID; un fallo apunta a una conversión numérica del ID en el front que hay que buscar y corregir (`grep -rnE "parseInt|Number\(|isNaN" front/src`).

- [ ] **Step 3: Commit**

```bash
git add front/e2e/open-space.spec.js
git commit -m "test(front): verificar que las URLs del open space usan UUID (#265)"
```

---

### Task 5: ADR 004 y documentación

**Files:**
- Create: `docs/adrs/004_uuid_publico_para_open_space.md`
- Modify: `docs/README.md` (lista de ADRs, después de la línea del ADR 003)
- Modify: `back/CLAUDE.md` (sección "Key Implementation Patterns")

- [ ] **Step 1: Escribir el ADR**

`docs/adrs/004_uuid_publico_para_open_space.md`:

```markdown
# [ADR 004] UUID público para Open Space

- Fecha de ultima actualización: 2026/11/30
- Autor: Nahuel Garbezza
- Participantes: Nahuel Garbezza
- Fecha de decisión: 2026/11/30

----

En el contexto de la issue [#265](https://github.com/10Pines/smart-open-space/issues/265) ("Hash IDs for Open Spaces"), decidimos agregar a `OpenSpace` una columna `uuid` (UUID v4 aleatorio, único) y usarla como único identificador hacia afuera del back: rutas REST, DTO de respuesta, clave del caché de agenda y mensajes de WebSocket. La PK `Long` sigue existiendo, es interna y no sale del back.

Casi toda la API es pública (`GET /**` y varios `PUT`/`POST`), así que el ID es lo único que protege un Open Space: con un ID numérico autoincremental (`/os/3`) cualquiera puede recorrer los Open Spaces de a uno. Un UUID aleatorio no se puede predecir ni enumerar.

Descartamos cambiar la PK a UUID, aunque sería lo más coherente con el [ADR 001](/docs/adrs/001_id_nuevas_entidades_dominio.md): obliga a migrar las 9 claves foráneas hacia `open_space` y sus secuencias sobre datos de producción, con riesgo alto para el mismo resultado de seguridad. Descartamos también un hash determinístico del ID numérico (el ejemplo de la issue, `sha256("3")`): se enumera probando 1, 2, 3…

Aceptamos que los links numéricos ya repartidos (`/os/<número>`) dejen de funcionar, porque mantenerlos dejaría esos Open Spaces enumerables.

La migración usa `gen_random_uuid()`, disponible sin extensión desde PostgreSQL 13.

## Limitaciones

El UUID pasa a ser un secreto compartido (el link), pero no hay autorización real detrás. Quedan abiertas:

- [#631](https://github.com/10Pines/smart-open-space/issues/631): endpoints de `/openSpace` y `/talk` accesibles sin autenticación.
- [#632](https://github.com/10Pines/smart-open-space/issues/632): `GET /talk/{talkID}` público con ID numérico secuencial.
- [#633](https://github.com/10Pines/smart-open-space/issues/633): `GET /openSpace/user/{userID}` sin autenticación.
```

- [ ] **Step 2: Actualizar el índice y `back/CLAUDE.md`**

En `docs/README.md`, después de la línea del ADR 003:

```markdown
- [004 - UUID público para Open Space](/docs/adrs/004_uuid_publico_para_open_space.md)
```

En `back/CLAUDE.md`, al final de "Key Implementation Patterns" (antes de "Testing Guidelines"):

```markdown
### Identificadores de Open Space
`OpenSpace` se expone siempre por su `uuid` (rutas, DTOs, clave del caché de agenda, mensajes de WebSocket). El `Long id` es la PK interna y no debe salir del back. Los servicios reciben el UUID y lo resuelven con `findByUuid`. Ver ADR 004.
```

- [ ] **Step 3: Commit**

```bash
git add docs/adrs/004_uuid_publico_para_open_space.md docs/README.md back/CLAUDE.md
git commit -m "docs: ADR 004 sobre el UUID público de Open Space (#265)"
```

---

### Task 6: Verificación final y PR

**Files:** ninguno.

- [ ] **Step 1: Suite completa del back**

Run: `cd back && ./gradlew test -x downloadNewrelic -x unzipAndSetUpNewrelic`
Expected: PASS.

- [ ] **Step 2: Suite completa del front y E2E**

Run: `cd front && npm test && npm run test:e2e`
Expected: PASS.

- [ ] **Step 3: Barrido de usos del ID numérico**

Run: `git grep -nE "openSpace(ID|Id)?: Long|osID: Long" back/src/main`
Expected: sin resultados (ningún parámetro de Open Space quedó como `Long`).

- [ ] **Step 4: Pedir confirmación al usuario antes de publicar**

Mostrar `git log --oneline origin/main..HEAD` y el resultado de los pasos 1 a 3, y preguntar si hace `git push -u origin feat/265-uuid-open-space` y abre el PR. Con el sí del usuario, el PR lleva `Closes #265`, un título como `feat: UUID público para Open Space (#265)` y este cuerpo (terminado con la línea `🤖 Generated with [Claude Code](https://claude.com/claude-code)`):

- Qué cambia y por qué (ADR 004).
- **Despliegue:** back y front deben salir juntos; los links `/os/<número>` dejan de funcionar.
- **A verificar antes de mergear:** que producción use PostgreSQL 13 o superior (`gen_random_uuid()` sin extensión) y haber corrido `flywayMigrate` sobre una copia de los datos.
- Limitaciones conocidas: #631, #632 y #633.
