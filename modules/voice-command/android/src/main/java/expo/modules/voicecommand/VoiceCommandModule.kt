package expo.modules.voicecommand

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * سماع أمر صوتي واحد عن طريق خدمة التعرف على الكلام الموجودة في الموبايل.
 * الرد: {words: [احتمالات], error: رقم الخطأ أو 0}. كل النداءات على SpeechRecognizer لازم تكون من الخيط الرئيسي.
 */
class VoiceCommandModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var turn: Turn? = null

  override fun definition() = ModuleDefinition {
    Name("VoiceCommand")

    Function("available") {
      appContext.reactContext?.let { SpeechRecognizer.isRecognitionAvailable(it) } ?: false
    }

    AsyncFunction("listen") { language: String, offline: Boolean, promise: Promise ->
      main.post {
        turn?.finish(emptyList(), SpeechRecognizer.ERROR_CLIENT)
        val context = appContext.reactContext?.applicationContext
        if (context == null) {
          promise.resolve(mapOf("words" to emptyList<String>(), "error" to SpeechRecognizer.ERROR_CLIENT))
        } else {
          turn = Turn(context, language, offline, promise).also { it.start() }
        }
      }
      Unit
    }

    Function("cancel") {
      main.post { turn?.finish(emptyList(), SpeechRecognizer.ERROR_CLIENT) }
      Unit
    }

    OnDestroy {
      main.post { turn?.finish(emptyList(), SpeechRecognizer.ERROR_CLIENT) }
      Unit
    }
  }

  private inner class Turn(private val context: Context, private val language: String, private val offline: Boolean, private val promise: Promise) : RecognitionListener {
    private var recognizer: SpeechRecognizer? = null
    private var heard: List<String> = emptyList()
    private var done = false
    // خدمة الموبايل ساعات مابتردش خالص: بعد 15 ثانية نقفل بنفسنا
    private val limit = Runnable { finish(heard, if (heard.isEmpty()) SpeechRecognizer.ERROR_SPEECH_TIMEOUT else 0) }

    fun start() {
      try {
        val r = SpeechRecognizer.createSpeechRecognizer(context)
        recognizer = r
        r.setRecognitionListener(this)
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language)
          putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, offline)
        })
        main.postDelayed(limit, 15000)
      } catch (e: Exception) {
        finish(emptyList(), SpeechRecognizer.ERROR_CLIENT)
      }
    }

    fun finish(words: List<String>, error: Int) {
      if (done) return
      done = true
      main.removeCallbacks(limit)
      try {
        recognizer?.setRecognitionListener(null)
        recognizer?.cancel()
        recognizer?.destroy()
      } catch (e: Exception) {
        // الخدمة اتقفلت لوحدها
      }
      recognizer = null
      if (turn === this) turn = null
      promise.resolve(mapOf("words" to words, "error" to error))
    }

    private fun read(b: Bundle?): List<String> =
      b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.filter { it.isNotBlank() } ?: emptyList()

    override fun onResults(results: Bundle?) {
      val words = read(results).ifEmpty { heard }
      finish(words, if (words.isEmpty()) SpeechRecognizer.ERROR_NO_MATCH else 0)
    }

    override fun onPartialResults(partialResults: Bundle?) {
      val words = read(partialResults)
      if (words.isNotEmpty()) heard = words
    }

    override fun onError(error: Int) {
      // ساعات الخدمة بتفهم الجملة وبعدها ترجع خطأ: ناخد اللي اتفهم
      if (heard.isNotEmpty()) finish(heard, 0) else finish(emptyList(), error)
    }

    override fun onReadyForSpeech(params: Bundle?) {}
    override fun onBeginningOfSpeech() {}
    override fun onRmsChanged(rmsdB: Float) {}
    override fun onBufferReceived(buffer: ByteArray?) {}
    override fun onEndOfSpeech() {}
    override fun onEvent(eventType: Int, params: Bundle?) {}
  }
}
