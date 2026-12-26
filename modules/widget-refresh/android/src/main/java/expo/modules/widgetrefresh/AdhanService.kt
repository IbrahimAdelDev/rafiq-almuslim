package expo.modules.widgetrefresh

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.media.VolumeProvider
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import kotlin.math.ceil

/**
 * يشغّل الأذان كاملًا بصوت المنبه. يقف من زر الصوت أو من الزر الكبير في شاشة الأذان فقط،
 * وسحب الإشعار لا يوقفه.
 */
class AdhanService : Service() {
  private val main = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var session: MediaSession? = null
  private var focus: AudioFocusRequest? = null
  private var item: AdhanItem? = null
  private var listening = false
  private lateinit var audio: AudioManager

  private val volumeKeys = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      val now = intent.getIntExtra("android.media.EXTRA_VOLUME_STREAM_VALUE", -1)
      val before = intent.getIntExtra("android.media.EXTRA_PREV_VOLUME_STREAM_VALUE", -1)
      if (now != before) finish()
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) { stopSelf(); return START_NOT_STICKY }
    if (intent.action == SHOW) {
      // المستخدم سحب الإشعار والأذان شغال: نرجّعه
      if (player != null) item?.let { foreground(it) } else stopSelf()
      return START_NOT_STICKY
    }
    val next = AdhanItem.from(intent)
    release()
    item = next
    playing = next
    foreground(next)
    if (inCall()) {
      // أثناء المكالمة: اهتزاز وإشعار فقط، من غير أذان في ودن المستخدم
      vibrate()
      finish()
      plainNotification(this, next, silent = true)
      return START_NOT_STICKY
    }
    play(next)
    return START_NOT_STICKY
  }

  private fun inCall() = audio.mode == AudioManager.MODE_IN_CALL || audio.mode == AudioManager.MODE_IN_COMMUNICATION || audio.mode == AudioManager.MODE_RINGTONE

  private fun play(next: AdhanItem) {
    val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(attributes)
        .setOnAudioFocusChangeListener({ if (it < 0 && inCall()) finish() }, main).build().also { audio.requestAudioFocus(it) }
    }
    val gain = if (next.volume > 0) level(next.volume) else 1f
    val made = listOf(next.sound, Adhan.DEFAULT, "bell").firstNotNullOfOrNull {
      try { Adhan.player(this, it, attributes) } catch (e: Exception) { null }
    }
    if (made == null) { finish(); return }
    player = made
    made.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK)
    made.setOnCompletionListener { finish() }
    made.setOnErrorListener { _, _, _ -> finish(); true }
    made.setVolume(gain, gain)
    made.start()
    vibrate()
    session()
    // ننتظر لحظة عشان رفع الصوت نفسه ما يتحسبش ضغطة على الزر
    main.postDelayed({ listen() }, 1500)
    // يظهر زر الإيقاف في نص الشاشة لو التطبيق مفتوح أو مسموح له بالظهور فوق التطبيقات
    try { startActivity(screen(this, next)) } catch (e: RuntimeException) { /* يكفي الإشعار */ }
  }

  private fun listen() {
    if (player == null || listening) return
    val filter = IntentFilter("android.media.VOLUME_CHANGED_ACTION")
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(volumeKeys, filter, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(volumeKeys, filter)
    listening = true
  }

  /** يستقبل زر الصوت حتى والشاشة مقفولة */
  private fun session() {
    session = MediaSession(this, "rafiq-adhan").apply {
      setPlaybackToRemote(object : VolumeProvider(VOLUME_CONTROL_RELATIVE, 100, 100) {
        override fun onAdjustVolume(direction: Int) { if (direction != 0) main.post { finish() } }
      })
      setPlaybackState(PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, 0, 1f).build())
      isActive = true
    }
  }

  /** لا نرفع الصوت في السماعات فوق مستوى الهاتف الحالي حمايةً للسمع */
  private fun headphones(): Boolean {
    val types = setOf(
      AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
      AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_USB_HEADSET, 26 /* BLE_HEADSET */
    )
    return audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in types }
  }

  /**
   * يضبط مستوى المنبه على النسبة المطلوبة، ويرجّع معامل صوت المشغّل للفرق الباقي،
   * لأن درجات صوت الهاتف قليلة (7 أو 15 درجة).
   */
  private fun level(percent: Int): Float {
    try {
      val exact = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM) * percent / 100f
      val step = ceil(exact).toInt().coerceAtLeast(1)
      val current = audio.getStreamVolume(AudioManager.STREAM_ALARM)
      if (headphones() && step >= current) return 1f
      val p = Adhan.prefs(this)
      if (!p.contains(OLD_VOLUME)) p.edit().putInt(OLD_VOLUME, current).commit()
      audio.setStreamVolume(AudioManager.STREAM_ALARM, step, 0)
      return (exact / step).coerceIn(0.05f, 1f)
    } catch (e: SecurityException) {
      return 1f // وضع عدم الإزعاج يمنع التعديل
    }
  }

  @Suppress("DEPRECATION")
  private fun vibrate() {
    val v = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
    val pattern = longArrayOf(0, 500, 300, 500, 300, 500)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) v.vibrate(VibrationEffect.createWaveform(pattern, -1)) else v.vibrate(pattern, -1)
  }

  private fun foreground(next: AdhanItem) {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "الأذان", NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      })
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val open = PendingIntent.getActivity(this, 2, screen(this, next), flags)
    val again = PendingIntent.getService(this, 3, Intent(this, AdhanService::class.java).setAction(SHOW), flags)
    val n = builder(this, CHANNEL).setSmallIcon(icon(this)).setColor(GREEN).setContentTitle(next.title).setContentText("افتح الإشعار أو اضغط زر الصوت لإيقاف الأذان")
      .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setOnlyAlertOnce(true)
      .setContentIntent(open).setFullScreenIntent(open, true).setDeleteIntent(again).build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(ID, n)
  }

  private fun release() {
    main.removeCallbacksAndMessages(null)
    if (listening) { unregisterReceiver(volumeKeys); listening = false }
    session?.release()
    session = null
    player?.release()
    player = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) focus?.let { audio.abandonAudioFocusRequest(it) }
    focus = null
    (getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)?.cancel()
    restoreVolume(this)
  }

  @Suppress("DEPRECATION")
  private fun finish() {
    release()
    playing = null
    onStop?.invoke()
    stopForeground(true)
    stopSelf()
  }

  override fun onDestroy() {
    release()
    playing = null
    onStop?.invoke()
    super.onDestroy()
  }

  companion object {
    private const val ID = 7300
    private const val CHANNEL = "adhan-live-v1"
    private const val CHANNEL_PLAIN = "adhan-plain-v1"
    private const val CHANNEL_SILENT = "adhan-silent-v1"
    private const val SHOW = "rafiq.SHOW"
    private const val OLD_VOLUME = "old_volume"
    private const val GREEN = 0xFF0B6B45.toInt()

    /** الأذان الشغال حاليًا، وشاشة الإيقاف تقفل نفسها لما يخلص */
    @Volatile var playing: AdhanItem? = null
    var onStop: (() -> Unit)? = null

    fun stop(context: Context) { context.stopService(Intent(context, AdhanService::class.java)) }

    fun screen(context: Context, item: AdhanItem): Intent =
      item.put(Intent(context, AdhanActivity::class.java)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NO_USER_ACTION)

    /** يرجّع مستوى صوت المنبه زي ما كان، حتى لو التطبيق اتقفل فجأة أثناء الأذان */
    fun restoreVolume(context: Context) {
      val p = Adhan.prefs(context)
      if (!p.contains(OLD_VOLUME)) return
      try {
        (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).setStreamVolume(AudioManager.STREAM_ALARM, p.getInt(OLD_VOLUME, 0), 0)
      } catch (e: SecurityException) { /* وضع عدم الإزعاج */ }
      p.edit().remove(OLD_VOLUME).commit()
    }

    @Suppress("DEPRECATION")
    private fun builder(context: Context, channel: String) =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, channel) else Notification.Builder(context).setPriority(Notification.PRIORITY_MAX)

    private fun icon(context: Context): Int {
      val own = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
      return if (own != 0) own else android.R.drawable.ic_lock_idle_alarm
    }

    fun plainNotification(context: Context, item: AdhanItem, silent: Boolean = false) {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val channel = if (silent) CHANNEL_SILENT else CHANNEL_PLAIN
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager.createNotificationChannel(NotificationChannel(channel, if (silent) "الأذان أثناء المكالمات" else "تنبيه الصلاة البديل", NotificationManager.IMPORTANCE_HIGH).apply {
          if (silent) setSound(null, null) else setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
          )
        })
      }
      val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?.let { PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
      try {
        manager.notify(ID + 1, builder(context, channel).setSmallIcon(icon(context)).setColor(GREEN).setContentTitle(item.title).setContentText(item.body).setAutoCancel(true).setContentIntent(open).build())
      } catch (e: SecurityException) { /* الإشعارات مقفولة */ }
    }
  }
}
