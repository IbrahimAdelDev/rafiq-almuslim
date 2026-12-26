package expo.modules.widgetrefresh

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.widget.RemoteViews
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * ودجت مواقيت الصلاة. المواقيت محسوبة مسبقًا من التطبيق (60 يومًا)،
 * والودجت يختار الصلاة القادمة ويعرضها بتوقيت الهاتف الحالي، فالتوقيت الصيفي والشتوي مضبوطان تلقائيًا.
 */
abstract class PrayerWidget(private val kind: Int) : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { draw(context, manager, it, kind) }
    schedule(context)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    draw(context, manager, id, kind)
  }

  companion object {
    const val KEY = "data"
    private const val SMALL = 0
    private const val STRIP = 1
    private const val MEDIUM = 2
    private const val LARGE = 3
    private val LAYOUTS = intArrayOf(R.layout.rq_small, R.layout.rq_strip, R.layout.rq_medium, R.layout.rq_large)
    private val NAMES = arrayOf("الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء")
    private val CELLS = intArrayOf(R.id.rq_c0, R.id.rq_c1, R.id.rq_c2, R.id.rq_c3, R.id.rq_c4, R.id.rq_c5)
    private val TIMES = intArrayOf(R.id.rq_t0, R.id.rq_t1, R.id.rq_t2, R.id.rq_t3, R.id.rq_t4, R.id.rq_t5)
    val ALL: List<Class<out PrayerWidget>> = listOf(PrayerSmall::class.java, PrayerStrip::class.java, PrayerMedium::class.java, PrayerLarge::class.java)

    private class Next(val index: Int, val at: Long, val times: LongArray, val hijri: String, val place: String)

    fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("rafiq_widget", Context.MODE_PRIVATE)

    private fun dayKey(millis: Long): String {
      val c = Calendar.getInstance()
      c.timeInMillis = millis
      return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    private fun next(context: Context, now: Long): Next? {
      val raw = prefs(context).getString(KEY, null) ?: return null
      return try {
        val root = JSONObject(raw)
        val days = root.getJSONArray("days")
        val today = dayKey(now)
        var hijri = ""
        for (i in 0 until days.length()) {
          val day = days.getJSONObject(i)
          if (day.getString("d") == today) hijri = day.getString("h")
        }
        for (i in 0 until days.length()) {
          val t = days.getJSONObject(i).getJSONArray("t")
          val times = LongArray(6) { t.getLong(it) }
          for (p in 0 until 6) if (p != 1 && times[p] > now) return Next(p, times[p], times, hijri, root.getString("place"))
        }
        null
      } catch (e: org.json.JSONException) {
        null
      }
    }

    private fun clock(millis: Long, suffix: Boolean): String {
      val c = Calendar.getInstance()
      c.timeInMillis = millis
      val h = c.get(Calendar.HOUR_OF_DAY)
      val text = String.format(Locale.US, "%d:%02d", if (h % 12 == 0) 12 else h % 12, c.get(Calendar.MINUTE))
      return if (suffix) text + (if (h < 12) " ص" else " م") else text
    }

    /** يختار الشكل المناسب للمقاس الحالي بعد التكبير أو التصغير */
    private fun shape(manager: AppWidgetManager, id: Int, kind: Int): Int {
      val o = manager.getAppWidgetOptions(id)
      val w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
      val h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
      if (w == 0 || h == 0) return kind
      return when {
        h < 90 -> STRIP
        w < 170 -> SMALL
        h >= 190 -> LARGE
        w >= 230 -> MEDIUM
        else -> SMALL
      }
    }

    private fun draw(context: Context, manager: AppWidgetManager, id: Int, kind: Int) {
      val layout = shape(manager, id, kind)
      val v = RemoteViews(context.packageName, LAYOUTS[layout])
      val now = System.currentTimeMillis()
      val n = next(context, now)
      if (n == null) {
        v.setTextViewText(R.id.rq_name, "رفيق المسلم")
        v.setTextViewText(R.id.rq_time, "افتح التطبيق")
        v.setTextViewText(R.id.rq_hijri, "")
        v.setTextViewText(R.id.rq_place, "")
        v.setTextViewText(R.id.rq_left, "")
      } else {
        v.setTextViewText(R.id.rq_name, NAMES[n.index])
        v.setTextViewText(R.id.rq_time, clock(n.at, true))
        v.setTextViewText(R.id.rq_hijri, n.hijri)
        v.setTextViewText(R.id.rq_place, n.place)
        v.setChronometerCountDown(R.id.rq_left, true)
        v.setChronometer(R.id.rq_left, SystemClock.elapsedRealtime() + (n.at - now), null, true)
      }
      if (layout >= MEDIUM) {
        for (i in 0 until 6) {
          v.setTextViewText(TIMES[i], if (n == null) "" else clock(n.times[i], false))
          v.setInt(CELLS[i], "setBackgroundResource", if (n != null && i == n.index) R.drawable.rq_on else R.drawable.rq_off)
        }
      }
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        v.setOnClickPendingIntent(R.id.rq_root, PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      }
      manager.updateAppWidget(id, v)
    }

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      ALL.forEachIndexed { kind, type -> manager.getAppWidgetIds(ComponentName(context, type)).forEach { draw(context, manager, it, kind) } }
      schedule(context)
    }

    /** نحدّث لحظة دخول الصلاة القادمة، وعند منتصف الليل لتغيّر التاريخ الهجري */
    private fun schedule(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      if (ALL.all { manager.getAppWidgetIds(ComponentName(context, it)).isEmpty() }) return
      val now = System.currentTimeMillis()
      val midnight = Calendar.getInstance().apply {
        timeInMillis = now
        add(Calendar.DAY_OF_MONTH, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 1)
      }.timeInMillis
      val at = minOf(midnight, (next(context, now)?.at ?: Long.MAX_VALUE - 1000) + 500)
      val pending = PendingIntent.getBroadcast(
        context, 7002, Intent(context, ClockReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
        alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      } else {
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      }
    }
  }
}

class PrayerSmall : PrayerWidget(0)
class PrayerStrip : PrayerWidget(1)
class PrayerMedium : PrayerWidget(2)
class PrayerLarge : PrayerWidget(3)

/** تغيير الساعة أو المنطقة الزمنية، أو إعادة تشغيل الهاتف، أو دخول وقت الصلاة */
class ClockReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    PrayerWidget.refreshAll(context)
    Adhan.schedule(context)
  }
}
