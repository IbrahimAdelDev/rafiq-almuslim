package expo.modules.quranplayer

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.FileDataSource
import androidx.media3.datasource.ResolvingDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.ClippingMediaSource
import androidx.media3.exoplayer.source.ConcatenatingMediaSource2
import androidx.media3.exoplayer.source.MediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.extractor.ExtractorsFactory
import androidx.media3.extractor.mp3.Mp3Extractor
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

/**
 * مشغّل القرآن: خدمة مستقلة عن الشاشات، فبتكمل بعد الخروج من التطبيق وقفله، وبتظهر في شاشة القفل زي أي مشغّل صوت.
 * كل سورة مقطع واحد متصل في القايمة (آياتها ورا بعض)، فالتالي والسابق في شاشة القفل بيتنقلوا بين السور.
 */
@OptIn(UnstableApi::class)
class QuranService : MediaSessionService(), Player.Listener {
  private lateinit var player: ExoPlayer
  private var session: MediaSession? = null
  private var library: Library? = null
  private var art: ByteArray? = null

  override fun onCreate() {
    super.onCreate()
    player = ExoPlayer.Builder(this)
      // كلام: يقف وقت الأذان والمكالمات والتنبيهات، مش يوطّي صوته بس
      .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(), true)
      .setHandleAudioBecomingNoisy(true)
      .setWakeMode(C.WAKE_MODE_NETWORK)
      .build()
    player.addListener(this)
    val builder = MediaSession.Builder(this, player).setId("rafiq-quran")
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      builder.setSessionActivity(PendingIntent.getActivity(this, 40, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }
    session = builder.build()
    setMediaNotificationProvider(
      DefaultMediaNotificationProvider.Builder(this).setChannelId("quran-player-v1").setChannelName(R.string.rq_player_channel).build().apply { setSmallIcon(R.drawable.rq_player) }
    )
    live = this
    waiting?.let { waiting = null; it(this) }
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

  /**
   * شاشة الأذان لما بتتقفل بتوصل هنا كأن التطبيق اتقفل، والتلاوة وقتها واقفة مستنية الأذان يخلص.
   * فطول ما المستخدم ما وقّفهاش بنفسه بنسيبها تكمّل. الأصل بيقفل الخدمة لو الصوت مش طالع في اللحظة دي.
   */
  override fun onTaskRemoved(rootIntent: Intent?) {
    if (player.playWhenReady && player.playerError == null && player.playbackState != Player.STATE_ENDED && player.playbackState != Player.STATE_IDLE) return
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    remember()
    live = null
    player.removeListener(this)
    session?.release()
    session = null
    player.release()
    tell?.invoke(OFF)
    super.onDestroy()
  }

  /* ---- القايمة ---- */

  private fun source(l: Library, s: Int): MediaSource {
    val x = l.surahs[s]
    val files = ProgressiveMediaSource.Factory(
      ResolvingDataSource.Factory(FileDataSource.Factory(), l),
      ExtractorsFactory { arrayOf(Mp3Extractor(Mp3Extractor.FLAG_ENABLE_CONSTANT_BITRATE_SEEKING)) }
    )
    val image = art ?: resources.openRawResource(R.raw.rq_quran_art).use { it.readBytes() }.also { art = it }
    val info = MediaMetadata.Builder()
      .setTitle("سورة ${x.name}").setArtist(l.reciter).setAlbumTitle("القرآن الكريم")
      .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC).setIsPlayable(true).setIsBrowsable(false)
      .setArtworkData(image, MediaMetadata.PICTURE_TYPE_FRONT_COVER).build()
    val whole = ConcatenatingMediaSource2.Builder().setMediaItem(MediaItem.Builder().setMediaId(s.toString()).setMediaMetadata(info).build())
    for (ayah in ayat(l, s)) {
      val file: MediaSource = files.createMediaSource(MediaItem.fromUri(l.uri(ayah)))
      val end = l.end(ayah)
      whole.add(if (end > 0) ClippingMediaSource.Builder(file).setEndPositionMs(end).build() else file, l.length(ayah))
    }
    return whole.build()
  }

  /** ملفات السورة بالترتيب: البسملة (أول آية في الفاتحة) ثم الآيات. الفاتحة البسملة منها، والتوبة من غير بسملة. */
  private fun ayat(l: Library, s: Int): List<Int> {
    val x = l.surahs[s]
    return (if (basmala(s)) listOf(0) else emptyList()) + (x.first until x.first + x.count)
  }

  private fun basmala(s: Int) = s != 0 && s != 8

  internal fun load(l: Library, ayah: Int, play: Boolean, repeat: Boolean) {
    library = l
    val s = l.surahOf(ayah)
    val near = listOf(s - 1, s, s + 1).filter { it in l.surahs.indices }
    val index = ayah - l.surahs[s].first
    // من أول السورة: نبدأ بالبسملة
    val before = if (index == 0) emptyList() else ayat(l, s).take(index + (if (basmala(s)) 1 else 0))
    player.repeatMode = if (repeat) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
    player.setMediaSources(near.map { source(l, it) }, near.indexOf(s), if (before.isEmpty()) 0L else before.sumOf { l.length(it) } + 5)
    player.prepare()
    player.playWhenReady = play
  }

  /** دايمًا فيه سورة قبل وسورة بعد، عشان أزرار شاشة القفل تفضل شغالة */
  private fun neighbours() {
    val l = library ?: return
    if (player.mediaItemCount == 0) return
    val s = surah() ?: return
    val i = player.currentMediaItemIndex
    if (i == player.mediaItemCount - 1 && s + 1 < l.surahs.size) player.addMediaSource(source(l, s + 1))
    if (i == 0 && s > 0) player.addMediaSource(0, source(l, s - 1))
    // مانشيلش أكتر من كام سورة في الذاكرة
    if (player.currentMediaItemIndex > 2) player.removeMediaItems(0, player.currentMediaItemIndex - 1)
  }

  private fun surah(): Int? = player.currentMediaItem?.mediaId?.toIntOrNull()

  /** ترتيب الملف الحالي جوه السورة */
  private fun child(): Int {
    val t = player.currentTimeline
    if (t.isEmpty) return 0
    return (player.currentPeriodIndex - t.getWindow(player.currentMediaItemIndex, Timeline.Window()).firstPeriodIndex).coerceAtLeast(0)
  }

  private fun ayah(): Int {
    val l = library ?: return 0
    val s = surah() ?: return 0
    return l.surahs[s].first + (child() - (if (basmala(s)) 1 else 0)).coerceIn(0, l.surahs[s].count - 1)
  }

  fun toggle(play: Boolean) {
    if (play && (player.playbackState == Player.STATE_IDLE || player.playerError != null)) player.prepare()
    if (play && player.playbackState == Player.STATE_ENDED) player.seekToDefaultPosition()
    player.playWhenReady = play
  }

  /** الآية اللي بعدها أو قبلها */
  fun step(by: Int) {
    val t = player.currentTimeline
    if (t.isEmpty) return
    val w = t.getWindow(player.currentMediaItemIndex, Timeline.Window())
    val to = player.currentPeriodIndex + by
    when {
      to > w.lastPeriodIndex -> player.seekToNextMediaItem()
      to < w.firstPeriodIndex -> player.seekToPreviousMediaItem()
      else -> player.seekTo(player.currentMediaItemIndex, t.getPeriod(to, Timeline.Period()).positionInWindowMs.coerceAtLeast(0) + 1)
    }
    if (player.playerError != null) player.prepare()
  }

  fun jump(by: Int) {
    if (by > 0) player.seekToNextMediaItem() else player.seekToPreviousMediaItem()
    if (player.playerError != null) player.prepare()
  }

  fun repeat(on: Boolean) { player.repeatMode = if (on) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF }

  fun quit() {
    remember()
    player.stop()
    player.clearMediaItems()
    pauseAllPlayersAndStopSelf()
  }

  /* ---- الأخبار ---- */

  override fun onEvents(p: Player, events: Player.Events) {
    if (events.contains(Player.EVENT_MEDIA_ITEM_TRANSITION)) neighbours()
    if (events.containsAny(
        Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_POSITION_DISCONTINUITY, Player.EVENT_PLAY_WHEN_READY_CHANGED, Player.EVENT_IS_PLAYING_CHANGED,
        Player.EVENT_PLAYBACK_STATE_CHANGED, Player.EVENT_PLAYER_ERROR, Player.EVENT_REPEAT_MODE_CHANGED
      )
    ) {
      remember()
      tell?.invoke(state())
    }
  }

  override fun onPlayerError(error: PlaybackException) { android.util.Log.w("RafiqQuran", "playback", error) }

  fun state(): Map<String, Any> {
    val l = library
    if (l == null || player.mediaItemCount == 0) return OFF
    return mapOf(
      "on" to true, "playing" to (player.playWhenReady && player.playbackState != Player.STATE_ENDED && player.playerError == null), "loading" to (player.playWhenReady && player.playbackState == Player.STATE_BUFFERING),
      "error" to (player.playerError != null), "ayah" to ayah(), "reciter" to l.id, "repeat" to (player.repeatMode == Player.REPEAT_MODE_ONE)
    )
  }

  /** آخر مكان، عشان «كمّل الاستماع» يشتغل حتى لو التطبيق كان مقفول، والسور المستخدمة عشان المسح التلقائي ما يشيلهاش */
  private fun remember() {
    val l = library ?: return
    if (player.mediaItemCount == 0) return
    val a = ayah()
    val p = prefs(this)
    val used = "${l.id}/${String.format(java.util.Locale.US, "%03d", l.surahOf(a) + 1)}"
    val e = p.edit().putInt("ayah", a).putString("reciter", l.id).putLong("at", System.currentTimeMillis())
    val old = p.getStringSet("used", emptySet()) ?: emptySet()
    if (used !in old) e.putStringSet("used", old + used)
    e.apply()
  }

  companion object {
    val OFF: Map<String, Any> = mapOf("on" to false, "playing" to false, "loading" to false, "error" to false, "ayah" to 0, "reciter" to "", "repeat" to false)
    /** كله من الخيط الرئيسي */
    var live: QuranService? = null
    var waiting: ((QuranService) -> Unit)? = null
    var tell: ((Map<String, Any>) -> Unit)? = null
    fun prefs(c: Context): SharedPreferences = c.getSharedPreferences("rafiq_player", Context.MODE_PRIVATE)
  }
}
