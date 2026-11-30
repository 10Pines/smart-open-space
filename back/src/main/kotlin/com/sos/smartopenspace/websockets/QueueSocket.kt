package com.sos.smartopenspace.websockets

import tools.jackson.databind.ObjectMapper
import com.sos.smartopenspace.domain.OpenSpace
import com.sos.smartopenspace.dto.response.TalkResponseDTO
import com.sos.smartopenspace.services.QueueService
import org.springframework.stereotype.Component
import java.util.UUID

@Component
class QueueSocket(
  private val queueService: QueueService,
  objectMapper: ObjectMapper,
) : AbstractSocket<List<TalkResponseDTO>>(objectMapper) {
  override fun getData(uuid: UUID) = queueService.getQueueFromOpenSpaceUuid(uuid)
  override fun getData(os: OpenSpace) = queueService.getQueueFromOpenSpace(os)
}
