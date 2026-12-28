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
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/** شاشة الأذان: تظهر فوق قفل الشاشة، وفيها زر إيقاف كبير */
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

  /** صورة المسجد الحرام، وفوقها تظليل من فوق ومن تحت عشان الكلام والزر يبانوا والكعبة تفضل واضحة في النص */
  private fun draw(item: AdhanItem) {
    val gold = Color.parseColor("#F0CF7A")
    val soft = Color.parseColor("#F2F5F1")
    val photo = ImageView(this).apply {
      scaleType = ImageView.ScaleType.CENTER_CROP
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      setBackgroundColor(Color.BLACK)
      // موبايل ذاكرته مليانة: نكمل بخلفية سودا بدل ما الشاشة تقع
      try { setImageResource(R.drawable.rq_haram) } catch (_: Throwable) {}
    }
    val shade = View(this).apply {
      background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(
        Color.parseColor("#B3000000"), Color.parseColor("#80000000"), Color.TRANSPARENT, Color.TRANSPARENT, Color.parseColor("#A6000000"), Color.parseColor("#E6000000")
      ))
    }
    val column = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    // الصورة تحت شريط الحالة وأزرار الموبايل، والكلام بعيد عنهم
    val low = resources.configuration.screenHeightDp < 520
    val top = dp(if (low) 12 else 56)
    val bottom = dp(if (low) 12 else 36)
    column.setPadding(dp(24), top, dp(24), bottom)
    column.setOnApplyWindowInsetsListener { v, insets ->
      @Suppress("DEPRECATION")
      v.setPadding(dp(24), top + insets.systemWindowInsetTop, dp(24), bottom + insets.systemWindowInsetBottom)
      insets
    }
    fun text(value: String, size: Float, color: Int, face: Typeface) = label(value, size, color, face).apply { setShadowLayer(dp(6).toFloat(), 0f, dp(1).toFloat(), Color.parseColor("#CC000000")) }
    val head = font(R.font.rq_head, true)
    val body = font(R.font.rq_reg, false)
    column.addView(text("حان الآن وقت", 18f, soft, body))
    column.addView(text(item.name, 50f, Color.WHITE, head))
    column.addView(text(item.body, 17f, gold, body))
    column.addView(View(this), LinearLayout.LayoutParams(1, 0, 1f))
    val circle = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(Color.parseColor("#99000000"))
      setStroke(dp(2), gold)
    }
    val button = label("إيقاف", 27f, Color.WHITE, head).apply {
      background = RippleDrawable(ColorStateList.valueOf(Color.parseColor("#40FFFFFF")), circle, null)
      isClickable = true
      isFocusable = true
      contentDescription = "إيقاف الأذان"
      setOnClickListener { stop() }
    }
    val size = dp(if (low) 104 else 148)
    column.addView(button, LinearLayout.LayoutParams(size, size).apply { bottomMargin = dp(if (low) 6 else 16) })
    column.addView(text("أو اضغط زر الصوت", 15f, soft, body))
    val full = FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
    val root = FrameLayout(this)
    root.addView(photo, full)
    root.addView(shade, FrameLayout.LayoutParams(full))
    root.addView(column, FrameLayout.LayoutParams(full))
    // وضع الصوت: الشاشة كلها زر إيقاف
    if (PrayerWidget.prefs(this).getBoolean("easy", false)) {
      root.isClickable = true
      root.contentDescription = "المس أي مكان لإيقاف الأذان"
      root.setOnClickListener { stop() }
    }
    window.statusBarColor = Color.TRANSPARENT
    window.navigationBarColor = Color.TRANSPARENT
    @Suppress("DEPRECATION")
    root.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    setContentView(root)
  }
}
