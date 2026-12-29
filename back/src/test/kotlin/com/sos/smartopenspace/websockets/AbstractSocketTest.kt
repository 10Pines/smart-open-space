package com.sos.smartopenspace.websockets

import com.sos.smartopenspace.anOpenSpace
import com.sos.smartopenspace.services.QueueService
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.junit.jupiter.api.Test
import org.springframework.web.socket.CloseStatus
import org.springframework.web.socket.TextMessage
import org.springframework.web.socket.WebSocketSession
import tools.jackson.databind.ObjectMapper
import java.util.UUID

class AbstractSocketTest {
  private val openSpace = anOpenSpace()
  private val queueService = mockk<QueueService> {
    every { getQueueFromOpenSpaceUuid(any()) } returns emptyList()
    every { getQueueFromOpenSpace(any()) } returns emptyList()
  }
  private val socket = QueueSocket(queueService, ObjectMapper())

  private fun aSession() = mockk<WebSocketSession>(relaxUnitFun = true)

  private fun subscribe(session: WebSocketSession, uuid: UUID) =
    socket.handleMessage(session, TextMessage("\"$uuid\""))

  private fun verifyMessagesSent(session: WebSocketSession, times: Int) =
    verify(exactly = times) { session.sendMessage(TextMessage("[]")) }

  @Test
  fun `subscribing sends the current data to that session`() {
    val session = aSession()

    subscribe(session, openSpace.uuid)

    verifyMessagesSent(session, 1)
  }

  @Test
  fun `updates reach only the sessions subscribed to that open space`() {
    val subscribed = aSession()
    val subscribedToAnother = aSession()
    subscribe(subscribed, openSpace.uuid)
    subscribe(subscribedToAnother, UUID.randomUUID())

    socket.sendFor(openSpace)

    verifyMessagesSent(subscribed, 2)
    verifyMessagesSent(subscribedToAnother, 1)
  }

  @Test
  fun `closed sessions stop receiving updates`() {
    val session = aSession()
    subscribe(session, openSpace.uuid)

    socket.afterConnectionClosed(session, CloseStatus.NORMAL)
    socket.sendFor(openSpace)

    verifyMessagesSent(session, 1)
  }

  @Test
  fun `a message without a valid uuid is ignored`() {
    val session = aSession()

    socket.handleMessage(session, TextMessage("3"))
    socket.sendFor(openSpace)

    verifyMessagesSent(session, 0)
  }
}
