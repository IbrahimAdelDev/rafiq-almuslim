package expo.modules.liverecite

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * نفس تحليل الصوت بتاع Tilawa (src/runtime/fbank.ts، رخصة MIT) بس بكود أصلي: 80 نطاق، نافذة 25 مللي كل 10 مللي، 16 كيلوهرتز.
 * في المحرك نفسه بيتحسب بـ JavaScript من غير JIT، وده أبطأ عشرات المرات.
 */
internal class Fbank {
  private var pending = FloatArray(0)
  private val re = DoubleArray(NFFT)
  private val im = DoubleArray(NFFT)

  /** بيرجّع كل الشرائح الجديدة ورا بعض (80 رقم للشريحة)، وآخر المصفوفة خانة فاضية للعلامة */
  fun push(samples: FloatArray): FloatArray {
    val buf = pending + samples
    val count = if (buf.size < WIN) 0 else (buf.size - WIN) / HOP + 1
    val out = FloatArray(count * MELS + 1)
    for (f in 0 until count) frame(buf, f * HOP, out, f * MELS)
    pending = buf.copyOfRange(count * HOP, buf.size)
    return out
  }

  private fun frame(buf: FloatArray, off: Int, out: FloatArray, to: Int) {
    re.fill(0.0)
    im.fill(0.0)
    var mean = 0.0
    for (i in 0 until WIN) mean += buf[off + i]
    mean /= WIN
    var prev = buf[off] - mean
    for (i in 0 until WIN) {
      val x = buf[off + i] - mean
      re[i] = (x - 0.97 * prev) * WINDOW[i]
      prev = x
    }
    fft()
    for (m in 0 until MELS) {
      var e = 0.0
      val w = WEIGHTS[m]
      var k = STARTS[m]
      for (v in w) {
        e += v * (re[k] * re[k] + im[k] * im[k])
        k++
      }
      out[to + m] = ln(max(e, EPS)).toFloat()
    }
  }

  private fun fft() {
    for (i in 0 until NFFT) {
      val j = REVERSED[i]
      if (i < j) {
        val r = re[i]
        re[i] = re[j]
        re[j] = r
      }
    }
    var len = 2
    while (len <= NFFT) {
      val half = len / 2
      val stride = NFFT / len
      var a = 0
      while (a < NFFT) {
        for (k in 0 until half) {
          val wr = COS[k * stride]
          val wi = SIN[k * stride]
          val b = a + k + half
          val xr = re[b] * wr - im[b] * wi
          val xi = re[b] * wi + im[b] * wr
          re[b] = re[a + k] - xr
          im[b] = im[a + k] - xi
          re[a + k] += xr
          im[a + k] += xi
        }
        a += len
      }
      len *= 2
    }
  }

  companion object {
    const val MELS = 80
    private const val RATE = 16000.0
    private const val WIN = 400
    private const val HOP = 160
    private const val NFFT = 512
    private const val EPS = 1.1920928955078125e-7
    private val WINDOW = DoubleArray(WIN) { (0.5 - 0.5 * cos(2 * PI * it / (WIN - 1))).pow(0.85) }
    private val COS = DoubleArray(NFFT / 2) { cos(-2 * PI * it / NFFT) }
    private val SIN = DoubleArray(NFFT / 2) { sin(-2 * PI * it / NFFT) }
    private val REVERSED = IntArray(NFFT) { i ->
      var r = 0
      var x = i
      var b = 1
      while (b < NFFT) {
        r = (r shl 1) or (x and 1)
        x = x shr 1
        b = b shl 1
      }
      r
    }
    private val STARTS = IntArray(MELS)
    private val WEIGHTS: Array<DoubleArray>

    init {
      fun mel(hz: Double) = 1127 * ln(1 + hz / 700)
      val lo = mel(20.0)
      val step = (mel(RATE / 2 - 400) - lo) / (MELS + 1)
      WEIGHTS = Array(MELS) { m ->
        val l = lo + m * step
        val c = lo + (m + 1) * step
        val r = lo + (m + 2) * step
        val w = ArrayList<Double>()
        for (k in 0 until NFFT / 2) {
          val f = mel(k * RATE / NFFT)
          val v = min((f - l) / (c - l), (r - f) / (r - c))
          if (v > 0) {
            if (w.isEmpty()) STARTS[m] = k
            w.add(v)
          }
        }
        w.toDoubleArray()
      }
    }
  }
}
