package run.openbot.quickactions

import android.content.Intent
import android.os.Bundle
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.speech.RecognitionService

/** Makes OpenBot a full digital assistant, so Android shows its session over the current app. */
class AssistInteractionService : VoiceInteractionService() {
  override fun onReady() {
    super.onReady()
    AssistBridge.watchActivities(application)
  }
}

class AssistSessionService : VoiceInteractionSessionService() {
  override fun onNewSession(args: Bundle?): VoiceInteractionSession {
    AssistBridge.watchActivities(application)
    AssistBridge.note("new session")
    return AssistSession(this)
  }
}

/** Android requires a recognition service next to an assistant; OpenBot does its own speech. */
class AssistRecognitionService : RecognitionService() {
  override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
    listener?.error(android.speech.SpeechRecognizer.ERROR_CLIENT)
  }

  override fun onCancel(listener: Callback?) = Unit

  override fun onStopListening(listener: Callback?) = Unit
}
