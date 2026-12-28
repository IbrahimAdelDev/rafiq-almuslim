import subprocess as sp,time,re,os,sys,xml.etree.ElementTree as ET
PK='com.ibrahimadel.rafiqalmuslim'
os.makedirs('shots',exist_ok=True);n=[0];bad=[]
def sh(c,t=60):
    try: return sp.run(['adb','shell',c],capture_output=True,text=True,timeout=t).stdout
    except sp.TimeoutExpired: return ''
def shot(name):
    n[0]+=1;open(f'shots/{n[0]:02d}-{name}.png','wb').write((lambda:sp.run(['timeout','20','adb','exec-out','screencap','-p'],capture_output=True).stdout)())
def ui():
    r=''
    for _ in range(2):
        r=sh('rm -f /data/local/tmp/u.xml; uiautomator dump /data/local/tmp/u.xml 2>&1; cat /data/local/tmp/u.xml 2>&1',40)
        if '<hierarchy' in r:
            try:return ET.fromstring(r[r.index('<?xml'):r.rindex('>')+1])
            except Exception as e: print('  E xml',e)
        time.sleep(.5)
    print('  no dump because',repr(r[:200]),'| load',sh('cat /proc/loadavg').strip(),'| focus',sh('dumpsys window | grep mCurrentFocus').strip(),flush=True)
    return None
def find(txt):
    x=ui()
    if x is None: return None
    for e in x.iter('node'):
        s=(e.get('content-desc')or'')+'|'+(e.get('text')or'')
        if txt in s:
            a=list(map(int,re.findall(r'\d+',e.get('bounds'))));return ((a[0]+a[2])//2,(a[1]+a[3])//2,s)
def tap(txt,wait=1.5,must=True):
    p=(782,2217,'tab') if txt=='المصحف' else find(txt)
    print('tap',txt,p)
    if not p:
        if must: bad.append('missing '+txt)
        return False
    sh(f'input tap {p[0]} {p[1]}');time.sleep(wait);return True
def media():
    d=sh('dumpsys media_session')
    i=d.find('rafiq-quran');s=d[i:i+2500] if i>=0 else ''
    m=re.search(r'PlaybackState \{state=(\w+)\(?(\d*)\)?, position=(\d+)',s) or re.search(r'state=(\w+)[^,]*, position=(-?\d+)',s)
    t=re.search(r'description=([^\n]*)',s)
    return (m.group(0) if m else None, t.group(1) if t else None)
def playing(): 
    m=media()[0] or '';return 'PLAYING' in m or 'state=3' in m
def check(name,ok,info=''):
    print(('PASS ' if ok else 'FAIL ')+name,info,flush=True)
    if not ok: bad.append(name)
size=list(map(int,re.findall(r'\d+',sh('wm size'))[:2]));W,H=size;print(size)
for p in('POST_NOTIFICATIONS','RECORD_AUDIO','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION'): sh(f'pm grant {PK} android.permission.{p}')
sh('locksettings set-disabled false');sh('settings put system screen_off_timeout 600000');sh('settings put global hide_error_dialogs 1');sh('logcat -c');time.sleep(20)
sh(f'monkey -p {PK} -c android.intent.category.LAUNCHER 1');time.sleep(10)
time.sleep(25)
shot('home')
check('app is open',PK in sh('dumpsys activity activities | grep -i resumed'))
for i in range(8):
    if find("isn't responding"): tap('Close app',6,False);sh(f'monkey -p {PK} -c android.intent.category.LAUNCHER 1');time.sleep(6)
    tap('المصحف',4)
    if tap('شغّل',2,False): break
    print('first screen',ui() is not None and [e.get('text') or e.get('content-desc') for e in ui().iter('node')][:20])
    sh('settings put global hide_error_dialogs 1');sh(f'monkey -p {PK} -c android.intent.category.LAUNCHER 1');time.sleep(8)
time.sleep(12);shot('playing');print(media());check('plays in app',playing(),media())
time.sleep(12)
m=find('مشغّل القرآن');print(m);check('mini player',bool(m));check('moved past the first verse',bool(m) and 'آية 1|' not in m[2],m and m[2])
sh('input keyevent KEYCODE_HOME');time.sleep(6);check('plays after home',playing(),media())
sh('cmd statusbar expand-notifications');time.sleep(2);shot('shade');sh('cmd statusbar collapse')
sh('input keyevent 26');time.sleep(4);check('plays with screen off',playing());sh('input keyevent 26');time.sleep(2.5);shot('lockscreen');x=ui();print('LOCK',[t for e in x.iter('node') for t in [(e.get('text')or e.get('content-desc')or'').strip()] if t][:30] if x is not None else None)
sh('wm dismiss-keyguard');sh('input keyevent 82');time.sleep(2)
a=media();sh('cmd media_session dispatch next');time.sleep(9);b=media();check('next surah from controls',a[1]!=b[1] and playing(),(a,b));shot('after-next')
# السحب من التطبيقات الأخيرة
sh('input keyevent KEYCODE_APP_SWITCH');time.sleep(3);shot('recents');sh(f'input swipe {W//2} {H//2} {W//2} {H//12} 200');time.sleep(4)
rec=sh('dumpsys activity recents | grep -c "'+PK+'"');print('recents mentions',rec.strip())
sh('input keyevent KEYCODE_HOME');time.sleep(8);check('plays after swiping the app away',playing(),media());shot('swiped')
sh('dumpsys activity services '+PK+' | grep -i foreground');time.sleep(25);check('still playing later',playing(),media())
sh('cmd media_session dispatch pause');time.sleep(2);check('pause from controls',not playing());sh('cmd media_session dispatch play');time.sleep(3);check('play from controls',playing())
sh(f'monkey -p {PK} -c android.intent.category.LAUNCHER 1');time.sleep(10);shot('reopened');check('plays after reopening',playing())
tap('المصحف',2);m=find('مشغّل القرآن');check('mini player after reopening',bool(m),m)
if m:
    sh(f'input tap {m[0]} {m[1]}');time.sleep(2);shot('sheet')
    q=find('الآية التالية');sh(f'input tap {q[0]} {q[1]}') if q else bad.append('no next ayah');time.sleep(4);shot('sheet-next');check('plays after next ayah',playing(),media())
    sh('input keyevent BACK');time.sleep(1)
# الأذان وقت التشغيل
def texts():
    x=ui();return [t for e in (x.iter('node') if x is not None else []) for t in [(e.get('text')or e.get('content-desc')or'').strip()] if t][:14]
def state(tag):
    d=sh('dumpsys audio');i=d.find('Audio Focus stack');f=d[i:i+900]
    print('--',tag,media()[0],'| adhan service',sh('dumpsys activity services '+PK+' | grep -c AdhanService').strip(),'| focus',re.findall(r'gain: (\w+) -- flags|loss: (\w+)',f),'| top',sh('dumpsys activity activities | grep -i topResumed').strip()[:120],flush=True)
def adhan(way):
    sh(f'monkey -p {PK} -c android.intent.category.LAUNCHER 1');time.sleep(3)
    if not playing(): sh('cmd media_session dispatch play');time.sleep(3)
    if not find('الإعدادات'): tap('المصحف',2)
    tap('الإعدادات',2)
    for _ in range(7):
        p=find('جرّب الأذان')
        if p and p[1]<H*0.93: break
        sh(f'input swipe {W//2} {int(H*.75)} {W//2} {int(H*.4)} 400');time.sleep(1)
    if not p: bad.append('no adhan button '+way);return
    state(way+' before');sh(f'input tap {p[0]} {p[1]}')
    if way=='locked': time.sleep(1);sh('input keyevent 26')
    ok=False
    for i in range(20):
        time.sleep(1)
        if not playing(): ok=True;break
    state(way+' during');check('quran pauses for the adhan: '+way,ok);time.sleep(9 if not find('إيقاف') else 1);state(way+' during +4');print(texts());shot('adhan-'+way)
    if way=='button':
        q=find('إيقاف');print(q)
        if q: sh(f'input tap {q[0]} {q[1]}')
    else: sh('input keyevent KEYCODE_VOLUME_DOWN')
    for i in range(6): time.sleep(1);state(way+f' after {i+1}')
    check('quran continues after the adhan: '+way,playing(),media());shot('after-'+way)
    sh('input keyevent KEYCODE_WAKEUP');sh('wm dismiss-keyguard');time.sleep(1)
for w in('open','button','locked'): adhan(w)
sh('input keyevent BACK')
sh('input keyevent KEYCODE_WAKEUP');sh('wm dismiss-keyguard');time.sleep(2)
sh(f'monkey -p {PK} -c android.intent.category.LAUNCHER 1');time.sleep(4)
if tap('قفل المشغّل',3,False): check('close button stops it',not playing(),media())
print(sh('dumpsys shortcut '+PK+' | grep -A3 -i "ShortcutInfo"')[:600])
sh(f'am start -a android.intent.action.VIEW -d rafiqalmuslim://voice {PK}');time.sleep(5);shot('voice-mode');v=find('شاشة') or find('الإعدادات، ضغطة طويلة');check('voice shortcut opens voice mode',bool(v),v)
sh('input keyevent KEYCODE_HOME');sh(f'am force-stop {PK}')
log=sp.run(['adb','logcat','-d'],capture_output=True,text=True,errors='replace').stdout
open('shots/log.txt','w').write('\n'.join(l for l in log.split('\n') if re.search(r'RafiqQuran|FATAL|AndroidRuntime|ReactNativeJS|ExoPlayer|MediaSession|ForegroundService|'+PK,l))[-400000:])
check('no crash','FATAL EXCEPTION' not in log)
print('\n'.join('KEY '+l[:260] for l in log.split('\n') if re.search(r'RafiqQuran|onAudioFocusChange|dispatchFocus|AudioFocus|BECOMING_NOISY|MediaSessionService|MediaNotif|ForegroundServiceStart',l))[-9000:])
print('RESULT','OK' if not bad else bad)
sys.exit(0)
