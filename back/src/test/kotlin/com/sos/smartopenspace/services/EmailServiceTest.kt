package com.sos.smartopenspace.services

import com.sos.smartopenspace.aUser
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import jakarta.mail.Session
import jakarta.mail.internet.MimeMessage
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.springframework.mail.javamail.JavaMailSender
import org.springframework.test.util.ReflectionTestUtils
import java.net.URI
import java.net.URLDecoder
import java.util.Properties

class EmailServiceTest {
  private val userService = mockk<UserService>()
  private val message = MimeMessage(Session.getInstance(Properties()))
  private val emailSender = mockk<JavaMailSender>(relaxUnitFun = true) {
    every { createMimeMessage() } returns message
  }
  private val emailService = EmailService(userService, emailSender).also {
    ReflectionTestUtils.setField(it, "mailSender", "sos@example.com")
    ReflectionTestUtils.setField(it, "frontendResetUrl", "https://front.example.com")
  }

  @Test
  fun `the recovery link keeps an email with reserved characters intact`() {
    val email = "ana+os&co@example.com"
    val user = aUser()
    every { userService.findByEmail(email) } returns user
    every { userService.generatePasswordResetToken(user) } returns "a-token"

    emailService.sendRecoveryEmail(email)

    val link = Regex("href=\"([^\"]+)\"").find(message.content as String)!!.groupValues[1]
    // Decodifica la query como lo hace URLSearchParams en el front
    val params = URI(link).rawQuery.split("&").associate {
      val (name, value) = it.split("=", limit = 2)
      name to URLDecoder.decode(value, Charsets.UTF_8)
    }
    assertEquals(email, params["email"])
    assertEquals("a-token", params["token"])
    verify { emailSender.send(message) }
  }
}
