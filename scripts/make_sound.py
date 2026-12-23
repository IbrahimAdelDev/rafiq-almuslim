"""يولّد صوت المنبه (نغمة أجراس هادئة 28 ثانية، تعلو بالتدريج). لاستخدام أذان بدلًا منه راجع README."""
import numpy as np, wave
sr=22050; L=28; out=np.zeros(sr*L+sr*4)
def bell(t0,f,a,d=2.6):
    n=int(sr*d); t=np.arange(n)/sr; s=np.zeros(n)
    for r,g,k in ((1,1,1.6),(2,.45,2.4),(3.01,.22,3.6),(4.2,.1,5)): s+=g*np.sin(2*np.pi*f*r*t)*np.exp(-k*t)
    s*=np.minimum(1,t/.008); i=int(t0*sr); out[i:i+n]+=a*s[:max(0,len(out)-i)]
phrase=[(0,392),(.6,440),(1.2,523.25),(2.1,440),(2.7,523.25),(3.3,587.33)]
for r in range(6):
    g=min(1,.35+.16*r)
    for t,f in phrase: bell(r*4.6+t,f,g); bell(r*4.6+t,f/2,g*.4)
out=out[:sr*L]; out[-sr:]*=np.linspace(1,0,sr); out=np.tanh(out/np.abs(out).max()*1.6); out*=.95/np.abs(out).max()
w=wave.open('assets/sounds/prayer_alarm.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out*32767).astype('<i2').tobytes()); w.close()
