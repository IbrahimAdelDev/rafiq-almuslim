"""يعدّل حزمة محرك Tilawa (@tilawa/core 3.0.0، رخصة MIT) عشان الكلمة تظهر وقت نطقها على الموبايلات الضعيفة.
python3 scripts/patch-engine.py <tilawa-embedded.js الأصلي>
1) تحليل الصوت (fbank) بييجي جاهز من كوتلن بدل ما يتحسب في JavaScript من غير JIT. الأرقام نفسها.
2) مكان القارئ بيتبعت أول ما يتعرف، قبل فحص الأخطاء.
3) لو الموبايل متأخر، فحص الأخطاء بيستنى والكلمات تفضل ماشية. الفحص بيكمل بنفس الترتيب ونفس النتيجة.
"""
import sys
s = open(sys.argv[1], encoding='utf8').read()
def r(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a)
    s = s.replace(a, b)
r("""        const frames = fbank.push(pcm);
        for (const f of frames) {
          for (let m = 0; m < 80; m++) pending10.push(f[m]);
          pendingCount++;
        }
        return drainAvailable(false);""", """        const mark = pcm.length % 80 === 1 ? pcm[pcm.length - 1] : 0;
        if (mark <= -9998) {
          globalThis.__rqBehind = mark === -9998;
          const n = pcm.length - 1;
          for (let i = 0; i < n; i++) pending10.push(pcm[i]);
          pendingCount += n / 80;
          return drainAvailable(false);
        }
        const frames = fbank.push(pcm);
        for (const f of frames) {
          for (let m = 0; m < 80; m++) pending10.push(f[m]);
          pendingCount++;
        }
        return drainAvailable(false);""")
r("""      const te = tracker.push(trackerInput(ev));
      const ce = checker.push(ev, te);
      const out = [...te, ...ce];
""", """      const te = tracker.push(trackerInput(ev));
      const now2 = [...emit(te)];
      unchecked.push([ev, te]);
      for (let k = 0; unchecked.length && (unchecked.length > 60 || !globalThis.__rqBehind && k < 3); k++) now2.push(...checkStep(...unchecked.shift()));
      return now2;
    };
    const unchecked = [];
    const checkRest = () => {
      const all = [];
      while (unchecked.length) all.push(...checkStep(...unchecked.shift()));
      return all;
    };
    const checkStep = (ev, te) => {
      const ce = checker.push(ev, te);
      const out = [...ce];
""")
r("""          emitted.push(...stepEvidence(ch.evidence));
        }
        const teEnd = tracker.end();""", """          emitted.push(...stepEvidence(ch.evidence));
        }
        emitted.push(...checkRest());
        const teEnd = tracker.end();""")
r("""        const te = tracker.end();
        const ce = checker.end(te);""", """        checkRest();
        const te = tracker.end();
        const ce = checker.end(te);""")
out = "/* rafiq-live-1: @tilawa/core 3.0.0 (MIT, https://github.com/yazinsai/tilawa) + scripts/patch-engine.py */\n" + s
open('modules/live-recite/android/src/main/assets/tilawa/tilawa-embedded.js', 'w', encoding='utf8').write(out)
print(len(out))
