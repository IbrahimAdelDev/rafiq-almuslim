package expo.modules.widgetrefresh

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

/** شاشة الأذان: تظهر فوق قفل الشاشة، وفي نصها زر إيقاف كبير */
class AdhanActivity : Activity() {
  private val close: () -> Unit = { runOnUiThread { if (!isFinishing) finishAndRemoveTask() } }
  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    AdhanService.onStop = close
    draw(AdhanItem.from(intent))
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    draw(AdhanItem.from(intent))
  }

  override fun onResume() {
    super.onResume()
    if (AdhanService.playing == null) finishAndRemoveTask()
  }

  override fun onDestroy() {
    if (AdhanService.onStop === close) AdhanService.onStop = null
    super.onDestroy()
  }

  /** زر الصوت (أعلى أو أسفل) يوقف الأذان */
  override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
    if (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_MUTE) {
      stop()
      return true
    }
    return super.onKeyDown(code, event)
  }

  override fun onKeyUp(code: Int, event: KeyEvent): Boolean =
    if (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP) true else super.onKeyUp(code, event)

  private fun stop() {
    AdhanService.stop(this)
    finishAndRemoveTask()
  }

  private fun font(id: Int, bold: Boolean): Typeface =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) resources.getFont(id) else if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT

  private fun label(value: String, size: Float, color: Int, face: Typeface) = TextView(this).apply {
    text = value
    textSize = size
    setTextColor(color)
    typeface = face
    gravity = Gravity.CENTER
    textDirection = View.TEXT_DIRECTION_RTL
  }

  private fun draw(item: AdhanItem) {
    val gold = Color.parseColor("#D9B65A")
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(24), dp(48), dp(24), dp(48))
      background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(Color.parseColor("#0E5B3D"), Color.parseColor("#04140D"), Color.BLACK))
    }
    val head = font(R.font.rq_head, true)
    root.addView(label("حان الآن وقت", 17f, Color.parseColor("#CFE3D7"), font(R.font.rq_reg, false)))
    root.addView(label(item.name, 46f, Color.WHITE, head))
    root.addView(label(item.body, 16f, gold, font(R.font.rq_reg, false)))
    val circle = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(Color.parseColor("#1AFFFFFF"))
      setStroke(dp(2), gold)
    }
    val button = label("إيقاف", 28f, Color.WHITE, head).apply {
      background = RippleDrawable(ColorStateList.valueOf(Color.parseColor("#40FFFFFF")), circle, null)
      isClickable = true
      isFocusable = true
      contentDescription = "إيقاف الأذان"
      setOnClickListener { stop() }
    }
    root.addView(button, LinearLayout.LayoutParams(dp(168), dp(168)).apply { topMargin = dp(40); bottomMargin = dp(28) })
    root.addView(label("أو اضغط زر الصوت", 14f, Color.parseColor("#9DB5A8"), font(R.font.rq_reg, false)))
    // وضع الصوت: الشاشة كلها زر إيقاف
    if (PrayerWidget.prefs(this).getBoolean("easy", false)) {
      root.isClickable = true
      root.contentDescription = "المس أي مكان لإيقاف الأذان"
      root.setOnClickListener { stop() }
    }
    setContentView(root)
  }
}
