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
