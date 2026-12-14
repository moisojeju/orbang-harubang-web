import numpy as np
from scipy.signal import lfilter
from scipy.io.wavfile import write
from pathlib import Path
import subprocess
SR=32000
V={'a':(720,1220,2550),'e':(490,1950,2580),'i':(315,2240,3050),'o':(475,900,2550),'u':(345,790,2150),'eu':(330,1500,2250),'eo':(560,1200,2400),'ae':(650,1720,2530),'uh':(500,1420,2460),'er':(465,1390,1785),'ii':(390,1800,2570)}
# Each syllable is onset, vowel, coda; /y/ and /w/ are explicitly rendered glide onsets.
P={
'ko':[
 [('h','o','n'),('j','eo',''),('', 'o','p'),('s','eo',''),('y','e','')],
 [('m','o',''),('', 'i',''),('s','o',''),('', 'e',''),('s','eo',''),('m','a','n'),('n','a',''),('y','o','')]],
'en':[
 [('w','e','l'),('k','uh','m'),('t','u',''),('j','e',''),('j','u','')],
 [('s','i',''),('y','u',''),('', 'ae','t'),('m','o',''),('', 'i',''),('s','o','')]],
'zh':[
 [('hw','a','n'),('y','i','ng'),('d','a-o',''),('j','i',''),('zh','o-u','')],
 [('m','o',''),('y','i',''),('s','w-o',''),('j','i-e','n')]],
'ja':[
 [('ch','e',''),('j','u',''),('', 'e',''),('y','o',''),('', 'o',''),('k','o',''),('s','o','')],
 [('m','o',''),('', 'i',''),('s','o',''),('d','e',''),('', 'a',''),('', 'o',''),('', 'o','')]],
}
WORDS={'ko':('혼저 옵서예','모이소에서 만나요'),'en':('Welcome to Jeju','See you at Moiso'),'zh':('欢迎到济州','莫伊索见'),'ja':('チェジュへようこそ','モイソで会おう')}
SHAPES={4:[(64,.72),(67,.72),(65,.73),(60,1.31)],5:[(64,.52),(67,.52),(69,.55),(67,.64),(64,1.22)],6:[(64,.46),(67,.45),(69,.47),(67,.5),(65,.5),(60,1.15)],7:[(64,.43),(67,.43),(69,.43),(67,.43),(65,.44),(64,.44),(60,1.02)],8:[(64,.38),(67,.38),(69,.38),(67,.38),(65,.38),(64,.38),(62,.44),(60,1.02)]}
def osc(freq,t,decay=None):
 return np.sin(2*np.pi*freq*t)*(1 if decay is None else np.exp(-decay*t))
def contour(n,attack=.022,release=.055):
 t=np.arange(n)/SR
 return np.clip(t/attack,0,1)*np.clip((n/SR-t)/release,0,1)
def resonance(x,f,width):
 r=np.exp(-np.pi*width/SR)
 return lfilter([1-r], [1,-2*r*np.cos(2*np.pi*f/SR),r*r], x)
def buzz(f,t):
 hz=f*(1+.012*np.sin(2*np.pi*5.15*t))*(1-.025*np.exp(-30*t))
 ph=np.cumsum(hz/SR)*2*np.pi
 return sum(np.sin(k*ph-.21*k)/k**1.15 for k in range(1,33))
def approach(v,n):
 if v in ('y','w','hw'):return ('i' if v=='y' else 'u',.065)
 if v in ('m','n','ng','l','r'):return ('nasal',.060)
 return (None,0)
def vowel(x,tag):
 f=V.get(tag,V['uh'])
 return sum(weight*resonance(x,fr,b) for weight,fr,b in zip([.93,.72,.42,.18],[*f,3500],[100,125,195,280]))
def syll(spec,f,d,rng,ton=0):
 ini,vs,fin=spec
 n=round(d*SR); t=np.arange(n)/SR
 pitch=f*(1+ton*np.clip((t/d-.5),-.5,.5))
 carrier=buzz(pitch,t)
 a=vs.split('-'); main=a[-1]
 voiced=vowel(carrier,main)
 if len(a)>1:
  mix=np.clip(t/(.21*d),0,1);voiced=(1-mix)*vowel(carrier,a[0])+mix*voiced
 g,gdur=approach(ini,n)
 if g:
  mix=np.clip(t/gdur,0,1); gl=(resonance(carrier,285,145)*.80+resonance(carrier,1050,230)*.24 if g=='nasal' else vowel(carrier,g))
  voiced=mix*voiced+(1-mix)*gl
 else:
  fric=ini in ('s','h','sh','zh','ch','j')
  plosive=ini in ('j','ch','zh','k','t','d','b','p','g')
  if fric or plosive:
   duration=.065 if fric else .047
   s=rng.normal(size=n);nf=4300 if ini in ('s','sh','ch') else 2350
   breath=resonance(s,nf,950)*(.21 if ini=='s' else .16)
   gate=np.clip((duration-t)/duration,0,1)
   voiced=voiced*(1-.88*gate)+breath*gate*(1 if fric else np.exp(-28*t))
 if fin in ('m','n','ng','l'):
  mix=np.clip((t-max(d-.088,d*.72))/.075,0,1)
  tail=resonance(carrier,290 if fin!='l' else 450,160)*.9+resonance(carrier,1150,180)*.2
  voiced=(1-mix)*voiced+mix*tail
 elif fin in ('p','t','k'):
  voiced*=np.clip((d-t-.02)/.04,0,1)
 # Permit longer sung vowels without requiring another synthesis/API call.
 return .36*np.tanh(voiced*1.9)*contour(n)
def render(lang,code):
 rng=np.random.default_rng(3761)
 melody=[]
 for li,line in enumerate(code):
  phrase=list(SHAPES[len(line)])
  if li==0:phrase[-1]=(67,phrase[-1][1])
  melody.append((line,phrase))
 length=10; N=int(length*SR); mix=np.zeros(N); vox=np.zeros(N)
 def add(track,s,times):
  i=int(times*SR); L=min(len(s),N-i)
  if L>0:track[i:i+L]+=s[:L]
 t=.56
 for li,(line,shape) in enumerate(melody):
  for k,(p,(m,d)) in enumerate(zip(line,shape)):
   tones=[.04,.10,.01,-.07,.015]
   note=syll(p,440*2**((m-69)/12),d,rng,tones[k%5] if lang=='zh' else 0)
   add(vox,note,t);t+=d*.975
  t+=.32
 end=t+.60
 for i in range(18):
  tt=.24+i*.46
  if tt>end:break
  chord=[(48,55,60,64),(45,52,60,64),(41,48,57,60),(43,50,59,62)][(i//4)%4]
  m=chord[i%4]; f=440*2**((m-69)/12); b=np.arange(int(SR*1.15))/SR
  pl=(osc(f,b,4.9)+.21*osc(f*2,b,6.8)+.09*osc(f*3,b,9.2))*.093*contour(len(b),.008,.18)
  add(mix,pl,tt)
 for m in (60,64,67,72):
  b=np.arange(round(.65*SR))/SR;freq=440*2**((m-69)/12)
  add(mix,.027*(osc(freq,b,5)+.19*osc(freq*2,b,7))*contour(len(b),.008,.13),end-.18+(m-60)*.016)
 add(mix,vox,.0);add(mix,vox*.075,.10);add(mix,vox*.039,.20)
 audio=mix[:int(min(10,end+.52)*SR)]
 audio=audio/ max(np.abs(audio).max(),.000001)*.7
 p=Path('audio');p.mkdir(exist_ok=True);tmp=p/(lang+'.wav');dest=p/(lang+'.mp3')
 write(tmp,SR,np.rint(audio*32767).astype(np.int16))
 subprocess.run(['ffmpeg','-y','-v','error','-i',str(tmp),'-af','loudnorm=I=-18:LRA=7:TP=-2','-ar','44100','-codec:a','libmp3lame','-b:a','64k','-metadata','title=MOISO Welcome - '+lang,'-metadata','comment=Original formant-synthesized robot vocal and melody',str(dest)],check=True)
 print(lang,round(len(audio)/SR,2),dest.stat().st_size,list(WORDS[lang]))
if __name__=='__main__':
 for lang,phones in P.items():render(lang,phones)
