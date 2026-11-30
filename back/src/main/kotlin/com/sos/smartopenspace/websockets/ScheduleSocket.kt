package com.sos.smartopenspace.websockets

import tools.jackson.databind.ObjectMapper
import com.sos.smartopenspace.domain.OpenSpace
import com.sos.smartopenspace.dto.response.AssignedSlotResponseDTO
import com.sos.smartopenspace.services.OpenSpaceService
import com.sos.smartopenspace.translators.AssignedSlotTranslator
import org.springframework.stereotype.Component
import java.util.UUID

@Component
class ScheduleSocket(
  private val openSpaceService: OpenSpaceService,
  objectMapper: ObjectMapper
) : AbstractSocket<List<AssignedSlotResponseDTO>>(objectMapper) {
  override fun getData(uuid: UUID) = openSpaceService.findAssignedSlotsByUuid(uuid)
  override fun getData(os: OpenSpace) =
    os.assignedSlots.map { AssignedSlotTranslator.translateFrom(it) }

}
