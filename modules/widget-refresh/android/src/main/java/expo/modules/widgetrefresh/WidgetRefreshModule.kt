package expo.modules.widgetrefresh

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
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
