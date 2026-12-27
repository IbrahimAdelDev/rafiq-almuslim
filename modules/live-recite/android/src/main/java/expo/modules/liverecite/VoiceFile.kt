package expo.modules.liverecite

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import java.nio.ByteOrder

/** تسجيل مضغوط: AAC أحادي 32 كيلوبت (حوالي ربع ميجا في الدقيقة). كل الدوال من خيط واحد. */
internal class VoiceFile(path: String, private val rate: Int) {
  private val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
  private val muxer: MediaMuxer
  private val info = MediaCodec.BufferInfo()
  private var track = -1
  private var samples = 0L

  init {
    val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, 1).apply {
      setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
      setInteger(MediaFormat.KEY_BIT_RATE, 32_000)
      setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
    }
    try {
      codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      muxer = MediaMuxer(path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      codec.start()
    } catch (e: Exception) {
      codec.release()
      throw e
    }
  }

  private fun time() = samples * 1_000_000L / rate

  fun write(pcm: ShortArray, count: Int) {
    var at = 0
    var tries = 0
    while (at < count) {
      val i = codec.dequeueInputBuffer(20_000)
      if (i < 0) {
        drain(false)
        check(++tries < 100) { "encoder stalled" }
        continue
      }
      val buffer = codec.getInputBuffer(i)!!
      buffer.clear()
      val shorts = buffer.order(ByteOrder.nativeOrder()).asShortBuffer()
      val n = minOf(count - at, shorts.remaining())
      shorts.put(pcm, at, n)
      codec.queueInputBuffer(i, 0, n * 2, time(), 0)
      at += n
      samples += n
      drain(false)
    }
  }

  private fun drain(end: Boolean) {
    var idle = 0
    while (true) {
      val o = codec.dequeueOutputBuffer(info, if (end) 20_000L else 0L)
      if (o == MediaCodec.INFO_TRY_AGAIN_LATER) {
        if (!end || ++idle > 100) return
      } else if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        track = muxer.addTrack(codec.outputFormat)
        muxer.start()
      } else if (o >= 0) {
        val config = info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0
        if (info.size > 0 && !config && track >= 0) {
          val buffer = codec.getOutputBuffer(o)!!
          buffer.position(info.offset)
          buffer.limit(info.offset + info.size)
          muxer.writeSampleData(track, buffer, info)
        }
        codec.releaseOutputBuffer(o, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
      }
    }
  }

  /** بيقفل الملف. true لو فيه صوت اتحفظ. */
  fun close(): Boolean {
    var ok = false
    try {
      var i = -1
      var tries = 0
      while (i < 0 && tries++ < 100) {
        i = codec.dequeueInputBuffer(20_000)
        if (i < 0) drain(false)
      }
      if (i >= 0) {
        codec.queueInputBuffer(i, 0, 0, time(), MediaCodec.BUFFER_FLAG_END_OF_STREAM)
        drain(true)
      }
      ok = track >= 0
    } catch (_: Exception) {
    }
    try { codec.stop() } catch (_: Exception) {}
    codec.release()
    try { if (track >= 0) muxer.stop() } catch (_: Exception) { ok = false }
    try { muxer.release() } catch (_: Exception) {}
    return ok
  }
}
