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
