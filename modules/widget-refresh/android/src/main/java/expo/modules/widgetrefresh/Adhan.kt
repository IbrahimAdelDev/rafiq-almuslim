package expo.modules.widgetrefresh

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import org.json.JSONException
import org.json.JSONObject

/** أذان واحد: وقته وعنوانه وصوته */
/** volume: نسبة من 1 إلى 100، أو 0 = مستوى المنبه في الهاتف زي ما هو */
class AdhanItem(val at: Long, val name: String, val title: String, val body: String, val sound: String, val volume: Int) {
  fun put(intent: Intent): Intent = intent
    .putExtra("at", at).putExtra("name", name).putExtra("title", title).putExtra("body", body).putExtra("sound", sound).putExtra("volume", volume)

  companion object {
    fun from(o: JSONObject) = AdhanItem(o.getLong("at"), o.getString("name"), o.getString("title"), o.getString("body"), o.getString("sound"), o.optInt("volume", 100).coerceIn(0, 100))

    fun from(i: Intent) = AdhanItem(
      i.getLongExtra("at", 0L), i.getStringExtra("name") ?: "الصلاة", i.getStringExtra("title") ?: "حان الآن موعد الصلاة",
      i.getStringExtra("body") ?: "", i.getStringExtra("sound") ?: Adhan.DEFAULT, i.getIntExtra("volume", 100)
    )
  }
}

/** جدولة الأذان. الخطة (30 يومًا) محسوبة في التطبيق ومحفوظة هنا، فتتجدد بعد إعادة التشغيل من غير فتح التطبيق. */
object Adhan {
  const val DEFAULT = "qatami"
  private const val PLAN = "plan"
  private const val FIRST_CODE = 7100
  /** نجدول أقرب 12 أذانًا، وكل أذان يعيد جدولة اللي بعده */
  private const val AHEAD = 12
  private const val TEST_CODE = 7190
  private var previewPlayer: MediaPlayer? = null

  fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("rafiq_adhan", Context.MODE_PRIVATE)

  fun save(context: Context, json: String) {
    prefs(context).edit().putString(PLAN, json).apply()
    schedule(context)
  }

  private fun items(context: Context): List<AdhanItem> {
    val raw = prefs(context).getString(PLAN, null) ?: return emptyList()
    return try {
      val root = JSONObject(raw)
      val list = root.getJSONArray("items")
      (0 until list.length()).map { AdhanItem.from(list.getJSONObject(it)) }
    } catch (e: JSONException) {
      emptyList()
    }
  }

  private fun pending(context: Context, code: Int, item: AdhanItem?): PendingIntent {
    val intent = Intent(context, AdhanReceiver::class.java).setAction("rafiq.ADHAN.$code")
    item?.put(intent)
    return PendingIntent.getBroadcast(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun schedule(context: Context) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val now = System.currentTimeMillis()
    val next = items(context).filter { it.at > now + 500 }.sortedBy { it.at }.take(AHEAD)
    for (i in 0 until AHEAD) {
      val item = next.getOrNull(i)
      val target = pending(context, FIRST_CODE + i, item)
      if (item == null) alarms.cancel(target) else set(context, alarms, item.at, target)
    }
  }

  fun test(context: Context, json: String) {
    val o = JSONObject(json)
    val item = AdhanItem.from(o)
    set(context, context.getSystemService(Context.ALARM_SERVICE) as AlarmManager, item.at, pending(context, TEST_CODE, item))
  }

  private fun set(context: Context, alarms: AlarmManager, at: Long, target: PendingIntent) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarms.canScheduleExactAlarms()) {
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, target)
      return
    }
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val show = open?.let { PendingIntent.getActivity(context, 1, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), target)
  }

  private fun raw(sound: String): Int = when (sound) {
    "calm" -> R.raw.adhan_calm
    "madina" -> R.raw.adhan_madina
    "studio" -> R.raw.adhan_studio
    "short" -> R.raw.adhan_short
    "shalqar" -> R.raw.adhan_shalqar
    "nigeria" -> R.raw.adhan_nigeria
    "fajr" -> R.raw.adhan_fajr
    "bell" -> R.raw.rq_bell
    else -> R.raw.adhan_qatami
  }

  /** يجهّز المشغّل. الصوت إما اسم تسجيل داخل التطبيق أو ملف اختاره المستخدم (file://). */
  fun player(context: Context, sound: String, attributes: AudioAttributes): MediaPlayer {
    val p = MediaPlayer()
    try {
      p.setAudioAttributes(attributes)
      if (sound.startsWith("file:")) {
        p.setDataSource(context, Uri.parse(sound))
      } else {
        context.resources.openRawResourceFd(raw(sound)).use { p.setDataSource(it.fileDescriptor, it.startOffset, it.length) }
      }
      p.prepare()
      return p
    } catch (e: Exception) {
      p.release()
      throw e
    }
  }

  @Synchronized
  fun preview(context: Context, sound: String): Boolean {
    stopPreview()
    return try {
      val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
      previewPlayer = player(context, sound, attributes).also { it.start() }
      true
    } catch (e: Exception) {
      false
    }
  }

  @Synchronized
  fun stopPreview() {
    previewPlayer?.release()
    previewPlayer = null
  }
}

/** يستلم المنبه لحظة دخول الوقت ويشغّل خدمة الأذان */
class AdhanReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val item = AdhanItem.from(intent)
    // منبه متأخر جدًا (الهاتف كان مقفولًا مثلًا): لا نؤذن في غير الوقت
    if (System.currentTimeMillis() - item.at < 10 * 60000L) {
      val service = item.put(Intent(context, AdhanService::class.java))
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(service) else context.startService(service)
      } catch (e: RuntimeException) {
        // النظام منع تشغيل الخدمة: على الأقل يظهر إشعار بصوت المنبه
        AdhanService.plainNotification(context, item)
      }
    }
    Adhan.schedule(context)
    PrayerWidget.refreshAll(context)
  }
}
