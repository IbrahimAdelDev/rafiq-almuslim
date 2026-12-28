package expo.modules.quranplayer

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.ResolvingDataSource
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** سورة: أول آية فيها (0 إلى 6235) وعدد آياتها */
internal class Surah(val name: String, val first: Int, val count: Int)

/**
 * ملفات قارئ واحد، جاية جاهزة من التطبيق. كل آية ملف لوحدها، وبتتراجع ببصمتها (MD5) قبل ما تتشغّل،
 * زي src/recite.ts بالظبط وفي نفس المكان، فاللي نزل من هنا بيشتغل هناك والعكس.
 */
@OptIn(UnstableApi::class)
internal class Library(json: String) : ResolvingDataSource.Resolver {
  private val o = JSONObject(json)
  val id: String = o.getString("id")
  val reciter: String = o.getString("name")
  private val root = File(Uri.parse(o.getString("root")).path!!)
  private val urls = o.getJSONArray("urls").let { a -> List(a.length()) { a.getString(it) } }
  private val fixedUrls = o.getJSONArray("fixedUrls").let { a -> List(a.length()) { a.getString(it) } }
  private val fixed = o.getJSONArray("fixed").let { a -> List(a.length()) { a.getString(it) }.toSet() }
  private val sums = o.getString("h")
  private val kb = o.getJSONArray("k")
  private val ends = o.getJSONArray("e")
  private val msPerKb = o.getInt("msPerKb")
  val surahs: List<Surah> = o.getJSONArray("s").let { a -> List(a.length()) { a.getJSONArray(it).let { x -> Surah(x.getString(0), x.getInt(1), x.getInt(2)) } } }

  fun surahOf(ayah: Int) = surahs.indexOfLast { it.first <= ayah }.coerceAtLeast(0)

  private fun file(ayah: Int): String {
    val s = surahOf(ayah)
    return String.format(java.util.Locale.US, "%03d%03d.mp3", s + 1, ayah - surahs[s].first + 1)
  }

  /** نهاية التلاوة بالمللي ثانية لو بعدها سكوت طويل في الملف، أو 0 */
  fun end(ayah: Int): Long = ends.getInt(ayah) * 100L

  /** مدة تقريبية لحد ما الملف يتفتح ويتعرف طوله */
  fun length(ayah: Int): Long = end(ayah).takeIf { it > 0 } ?: (kb.getInt(ayah).toLong() * (if (file(ayah) in fixed) 64 else msPerKb)).coerceAtLeast(500)

  fun uri(ayah: Int): Uri = Uri.parse("ayah:$ayah")

  /** بيتنادى من خيط التحميل: يرجّع الملف من الموبايل، أو ينزّله ويراجعه الأول */
  override fun resolveDataSpec(dataSpec: DataSpec): DataSpec {
    val ayah = dataSpec.uri.schemeSpecificPart.toInt()
    return dataSpec.withUri(Uri.fromFile(get(ayah)))
  }

  private fun get(ayah: Int): File {
    val name = file(ayah)
    val odd = name in fixed
    val dir = File(File(root, id), name.substring(0, 3))
    val to = File(dir, if (odd) "fixed-$name" else name)
    if (to.exists()) return to
    dir.mkdirs()
    val want = sums.substring(ayah * 8, ayah * 8 + 8)
    var problem: IOException? = null
    for (base in if (odd) fixedUrls else urls) {
      val part = File(dir, "${to.name}.bg")
      try {
        if (fetch(base + name, part) != want) throw IOException("md5 $name")
        if (!part.renameTo(to) && !to.exists()) throw IOException("rename $name")
        return to
      } catch (e: IOException) {
        part.delete()
        if (Thread.interrupted()) { Thread.currentThread().interrupt(); throw e }
        problem = e
      }
    }
    throw problem ?: IOException(name)
  }

  private fun fetch(url: String, to: File): String {
    val c = URL(url).openConnection() as HttpURLConnection
    c.connectTimeout = 12000
    c.readTimeout = 15000
    try {
      if (c.responseCode != 200) throw IOException("HTTP ${c.responseCode}")
      val md = MessageDigest.getInstance("MD5")
      c.inputStream.use { input ->
        to.outputStream().use { out ->
          val b = ByteArray(16384)
          while (true) {
            if (Thread.currentThread().isInterrupted) throw IOException("stopped")
            val n = input.read(b)
            if (n < 0) break
            md.update(b, 0, n)
            out.write(b, 0, n)
          }
        }
      }
      return md.digest().take(4).joinToString("") { "%02x".format(it) }
    } finally {
      c.disconnect()
    }
  }
}
