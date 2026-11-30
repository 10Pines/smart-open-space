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
    val uuid = parseOpenSpaceUuid(message.payload) ?: return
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

internal fun parseOpenSpaceUuid(payload: String): UUID? =
  runCatching { UUID.fromString(payload.trim().removeSurrounding("\"")) }.getOrNull()
