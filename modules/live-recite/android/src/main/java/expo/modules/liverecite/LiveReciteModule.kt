package expo.modules.liverecite

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.PerformanceHintManager
import android.os.Process
import dev.tilawa.Passage
import dev.tilawa.Tilawa
import dev.tilawa.TilawaOptions
import dev.tilawa.TilawaSession
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

private const val RATE = 16_000
/** لو أكتر من كده (بـ 100 مللي) مستني في الطابور، فحص الأخطاء بيستنى والكلمات تفضل ماشية */
private const val BEHIND = 3

/**
 * التسميع المباشر: المايك بيدخل على محرك Tilawa على الجهاز نفسه، وبيتسجل مضغوط في نفس الوقت.
 * الصوت مش بيخرج من الموبايل، والإحصائيات بتاعة المكتبة مقفولة (telemetry = false).
 */
class LiveReciteModule : Module() {
  private class Take(val session: TilawaSession, val file: VoiceFile?, val record: AudioRecord) {
    val audio = Channel<FloatArray>(Channel.UNLIMITED)
    /** عدد الأجزاء (100 مللي) اللي لسه المحرك ماسمعهاش */
    val waiting = AtomicInteger(0)
    val jobs = mutableListOf<Job>()
    var reader: Thread? = null
    @Volatile var running = true
    @Volatile var samples = 0L
    @Volatile var saved = false
  }

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private val lock = Mutex()
  private var engine: Tilawa? = null
  private var take: Take? = null
  /** حزمة المحرك المعدّلة (scripts/patch-engine.py) هي اللي اتحزمت مع التطبيق */
  private var fast = false
  private var boost: Any? = null

  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw CodedException("NO_CONTEXT", "no context", null)
  private fun folder() = File(context.noBackupFilesDir, "tilawa")
  private fun size() = folder().walkTopDown().filter { it.isFile }.sumOf { it.length() }

  override fun definition() = ModuleDefinition {
    Name("LiveRecite")
    Events("onProgress", "onEvent", "onLag")

    /** حجم ملفات المحرك على الجهاز بالبايت */
    Function("size") { size().toDouble() }

    /** تنزيل المحرك أول مرة، أو تجهيزه في الذاكرة */
    AsyncFunction("load") Coroutine { ->
      lock.withLock {
        if (engine == null) {
          fast = try {
            context.assets.open("tilawa/tilawa-embedded.js").use { s -> ByteArray(40).let { b -> val n = s.read(b); n > 0 && String(b, 0, n, Charsets.UTF_8).startsWith("/* rafiq-live-1") } }
          } catch (_: Exception) { false }
          engine = guard {
            Tilawa.create(context, TilawaOptions(telemetry = false, onProgress = { p ->
              sendEvent("onProgress", mapOf("key" to p.key, "loaded" to p.loaded.toDouble(), "total" to p.total.toDouble()))
            }))
          }
          hurry()
        }
      }
      true
    }

    AsyncFunction("start") Coroutine { surah: Int, from: Int, to: Int, path: String ->
      lock.withLock {
        drop()
        val t = engine ?: throw CodedException("NOT_LOADED", "engine is not loaded", null)
        guard { begin(t, surah, from, to, path) }
      }
      true
    }

    /** بيرجّع المدة بالمللي، وهل التسجيل اتحفظ، وآخر أحكام المحرك */
    AsyncFunction("stop") Coroutine { ->
      lock.withLock { finish() }
    }

    AsyncFunction("cancel") Coroutine { ->
      lock.withLock { drop() }
      true
    }

    /** قفل المحرك من الذاكرة. files = امسح ملفاته كمان */
    AsyncFunction("unload") Coroutine { files: Boolean ->
      lock.withLock {
        drop()
        engine?.let { try { it.dispose() } catch (_: Throwable) {} }
        engine = null
        relax()
        if (files) folder().deleteRecursively()
      }
      true
    }

    OnDestroy {
      take?.running = false
      scope.launch {
        lock.withLock {
          drop()
          engine?.let { try { it.dispose() } catch (_: Throwable) {} }
          engine = null
          relax()
        }
        scope.cancel()
      }
    }
  }

  /** أي خطأ (حتى لو مكتبة المعالج مش موجودة) يرجع للواجهة كخطأ عادي، مش قفلة */
  private suspend fun <T> guard(block: suspend () -> T): T = try {
    block()
  } catch (e: CodedException) {
    throw e
  } catch (e: kotlinx.coroutines.CancellationException) {
    throw e
  } catch (e: Throwable) {
    throw CodedException("LIVE_RECITE", e.message ?: e.javaClass.simpleName, e)
  }

  /** خيط المحرك أولويته عالية، عشان النظام يشغّله على الأنوية السريعة */
  private fun hurry() {
    try {
      val tid = File("/proc/self/task").listFiles()?.firstOrNull { File(it, "comm").readText().trim().startsWith("tilawa-engine") }?.name?.toIntOrNull() ?: return
      Process.setThreadPriority(tid, Process.THREAD_PRIORITY_URGENT_DISPLAY)
      if (Build.VERSION.SDK_INT >= 31) boost = context.getSystemService(PerformanceHintManager::class.java)?.createHintSession(intArrayOf(tid), 40_000_000L)
    } catch (_: Throwable) {}
  }

  private fun relax() {
    try { if (Build.VERSION.SDK_INT >= 31) (boost as? PerformanceHintManager.Session)?.close() } catch (_: Throwable) {}
    boost = null
  }

  private fun worked(nanos: Long) {
    try { if (Build.VERSION.SDK_INT >= 31 && nanos > 0) (boost as? PerformanceHintManager.Session)?.reportActualWorkDuration(nanos) } catch (_: Throwable) {}
  }

  @SuppressLint("MissingPermission")
  private suspend fun begin(t: Tilawa, surah: Int, from: Int, to: Int, path: String) {
    if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) throw CodedException("NO_MIC", "RECORD_AUDIO is not granted", null)
    val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val record = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, RATE * 2))
    if (record.state != AudioRecord.STATE_INITIALIZED) {
      record.release()
      throw CodedException("NO_MIC", "microphone is unavailable", null)
    }
    var session: TilawaSession? = null
    try {
      session = t.startMemorization(Passage(surah, from, to))
      record.startRecording()
      if (record.recordingState != AudioRecord.RECORDSTATE_RECORDING) throw CodedException("NO_MIC", "microphone is busy", null)
    } catch (e: Throwable) {
      session?.dispose()
      record.release()
      throw e
    }
    // لو الضغط مش متاح على الجهاز، المتابعة تشتغل من غير تسجيل
    val file = try { VoiceFile(path, RATE) } catch (_: Exception) { null }
    val x = Take(session, file, record)
    take = x
    x.jobs += scope.launch {
      try { session.events.collect { sendEvent("onEvent", mapOf("json" to it.json)) } } catch (_: Exception) {}
    }
    x.jobs += scope.launch {
      try {
        val features = if (fast) Fbank() else null
        var told = 0L
        for (first in x.audio) {
          // لو متأخرين ناخد لحد 3 أجزاء مع بعض
          var a = first
          var n = 1
          while (n < 3) { a += x.audio.tryReceive().getOrNull() ?: break; n++ }
          val t0 = System.nanoTime()
          if (features == null) {
            session.pushAudio(a, RATE)
          } else {
            // آخر خانة علامة للمحرك: متأخرين ولا لأ
            val f = features.push(a)
            f[f.size - 1] = if (x.waiting.get() - n >= BEHIND) -9998f else -9999f
            session.pushAudio(f, RATE)
          }
          val now = System.nanoTime()
          worked(now - t0)
          val w = x.waiting.addAndGet(-n)
          if (now - told > 1_000_000_000L) {
            told = now
            sendEvent("onLag", mapOf("seconds" to w / 10.0, "fast" to fast))
          }
        }
      } catch (_: Exception) {}
    }
    x.reader = thread(name = "live-recite-mic") {
      val pcm = ShortArray(RATE / 10)
      var out = x.file
      while (x.running) {
        val n = record.read(pcm, 0, pcm.size)
        if (n < 0) break
        if (n == 0) continue
        x.samples += n
        x.waiting.incrementAndGet()
        x.audio.trySend(FloatArray(n) { pcm[it] / 32768f })
        try { out?.write(pcm, n) } catch (_: Exception) { out?.close(); out = null }
      }
      try { record.stop() } catch (_: Exception) {}
      record.release()
      x.saved = out?.close() ?: false
      x.audio.close()
    }
  }

  private suspend fun halt(x: Take) {
    x.running = false
    withContext(Dispatchers.IO) { x.reader?.join(5_000) }
  }

  private suspend fun finish(): Map<String, Any?> {
    val x = take ?: return mapOf("ms" to 0.0, "saved" to false, "events" to emptyList<String>())
    take = null
    halt(x)
    // نسيب المحرك يكمّل اللي في الطابور، بحد أقصى
    val last = withTimeoutOrNull(12_000) {
      x.jobs.getOrNull(1)?.join()
      try { x.session.end().map { it.json } } catch (_: Exception) { emptyList() }
    } ?: emptyList()
    withTimeoutOrNull(1_000) { x.jobs.getOrNull(0)?.join() }
    x.jobs.forEach { it.cancel() }
    x.session.dispose()
    return mapOf("ms" to x.samples * 1000.0 / RATE, "saved" to x.saved, "events" to last)
  }

  private suspend fun drop() {
    val x = take ?: return
    take = null
    halt(x)
    x.jobs.forEach { it.cancel() }
    x.session.dispose()
  }
}
