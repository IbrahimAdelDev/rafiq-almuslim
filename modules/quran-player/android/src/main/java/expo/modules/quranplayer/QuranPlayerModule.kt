package expo.modules.quranplayer

import android.content.ComponentName
import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** الوصلة بين التطبيق وخدمة تشغيل القرآن (QuranService) */
class QuranPlayerModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var link: ListenableFuture<MediaController>? = null
  private val context: Context? get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("QuranPlayer")
    Events("onState")

    OnCreate { main.post { QuranService.tell = { sendEvent("onState", it) } } }
    OnDestroy { main.post { QuranService.tell = null; unlink() }; Unit }

    Function("play") { library: String, ayah: Int, start: Boolean, repeat: Boolean ->
      main.post {
        val go = { s: QuranService -> s.load(Library(library), ayah, start, repeat) }
        val live = QuranService.live
        if (live != null) go(live) else {
          QuranService.waiting = go
          unlink()
          // الربط بيشغّل الخدمة، وهي بتبقى مستقلة أول ما التشغيل يبدأ
          context?.let { link = MediaController.Builder(it, SessionToken(it, ComponentName(it, QuranService::class.java))).buildAsync() }
        }
      }
      Unit
    }
    Function("toggle") { on: Boolean -> main.post { QuranService.live?.toggle(on) }; Unit }
    Function("step") { by: Int -> main.post { QuranService.live?.step(by) }; Unit }
    Function("jump") { by: Int -> main.post { QuranService.live?.jump(by) }; Unit }
    Function("repeat") { on: Boolean -> main.post { QuranService.live?.repeat(on) }; Unit }
    Function("stop") { main.post { unlink(); QuranService.live?.quit() }; Unit }
    /** يبعت الحالة الحالية: للتطبيق لما يتفتح والتشغيل شغال من قبله */
    Function("sync") { main.post { sendEvent("onState", QuranService.live?.state() ?: QuranService.OFF) }; Unit }
    Function("last") {
      context?.let { c ->
        val p = QuranService.prefs(c)
        if (!p.contains("ayah")) null
        else mapOf("ayah" to p.getInt("ayah", 0), "reciter" to p.getString("reciter", ""), "at" to p.getLong("at", 0L).toDouble(), "used" to (p.getStringSet("used", emptySet()) ?: emptySet()).toList())
      }
    }
    Function("clearUsed") { context?.let { QuranService.prefs(it).edit().remove("used").apply() }; Unit }
  }

  private fun unlink() { link?.let { MediaController.releaseFuture(it) }; link = null }
}
