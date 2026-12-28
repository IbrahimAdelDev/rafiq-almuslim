package expo.modules.widgetrefresh

import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.provider.Settings
import android.view.WindowManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WidgetRefreshModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WidgetRefresh")

    Function("setData") { json: String ->
      appContext.reactContext?.applicationContext?.let {
        PrayerWidget.prefs(it).edit().putString(PrayerWidget.KEY, json).apply()
        PrayerWidget.refreshAll(it)
      }
      Unit
    }

    /** خطة الأذان للأيام القادمة */
    Function("setAlarms") { json: String ->
      appContext.reactContext?.applicationContext?.let {
        // أذان انقطع فجأة قبل كده: نرجّع مستوى صوت المنبه
        if (AdhanService.playing == null) AdhanService.restoreVolume(it)
        Adhan.save(it, json)
      }
      Unit
    }

    Function("testAlarm") { json: String ->
      appContext.reactContext?.applicationContext?.let { Adhan.test(it, json) }
      Unit
    }

    Function("stopAdhan") {
      appContext.reactContext?.applicationContext?.let { AdhanService.stop(it) }
      Unit
    }

    Function("preview") { sound: String ->
      appContext.reactContext?.applicationContext?.let { Adhan.preview(it, sound) } ?: false
    }

    Function("stopPreview") {
      Adhan.stopPreview()
    }

    Function("canOverlay") {
      appContext.reactContext?.let { Settings.canDrawOverlays(it) } ?: false
    }

    /** وضع الصوت: لمس أي مكان في شاشة الأذان يوقفه */
    Function("setEasy") { on: Boolean ->
      appContext.reactContext?.applicationContext?.let { PrayerWidget.prefs(it).edit().putBoolean("easy", on).apply() }
      Unit
    }

    /** اختصار في قايمة الضغطة الطويلة على أيقونة التطبيق */
    Function("setShortcut") { id: String, label: String, url: String ->
      val c = appContext.reactContext?.applicationContext
      if (c != null && android.os.Build.VERSION.SDK_INT >= 25) {
        val open = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)).setPackage(c.packageName)
        val s = android.content.pm.ShortcutInfo.Builder(c, id).setShortLabel(label).setIcon(android.graphics.drawable.Icon.createWithResource(c, R.drawable.rq_voice)).setIntent(open).build()
        c.getSystemService(android.content.pm.ShortcutManager::class.java)?.dynamicShortcuts = listOf(s)
      }
      Unit
    }

    Function("is64Bit") {
      android.os.Process.is64Bit()
    }

    /** منع تصوير الشاشة أثناء فتح ديوان السر */
    Function("setSecure") { on: Boolean ->
      appContext.currentActivity?.let { activity ->
        activity.runOnUiThread {
          if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
      }
      Unit
    }

    /** أندرويد 14 فأحدث: هل يُسمح لشاشة الأذان بالظهور فوق القفل؟ */
    Function("canFullScreen") {
      val manager = appContext.reactContext?.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      Build.VERSION.SDK_INT < 34 || manager?.canUseFullScreenIntent() != false
    }

    Function("pin") { kind: String ->
      val context = appContext.reactContext?.applicationContext
      val target = PrayerWidget.ALL.firstOrNull { it.simpleName == "Prayer$kind" }
      if (context == null || target == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        false
      } else {
        val manager = AppWidgetManager.getInstance(context)
        manager.isRequestPinAppWidgetSupported && manager.requestPinAppWidget(ComponentName(context, target), null, null)
      }
    }
  }
}
