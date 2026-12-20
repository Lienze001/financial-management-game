"""Where's My Money? Original instrumental score. No samples or network calls.

Run with Python 3, numpy, scipy and imageio-ffmpeg. Pass an optional directory
for lossless masters. Game MP3s include half a second of wrap on either side.
"""
import sys, subprocess, math, wave
from pathlib import Path
from functools import lru_cache

import numpy as np
from scipy import signal, ndimage
from imageio_ffmpeg import get_ffmpeg_exe

RATE = 32000
TAU = math.tau
DEST = Path(__file__).resolve().parents[2] / 'public' / 'sounds'
DEST.mkdir(exist_ok=True)
FF = get_ffmpeg_exe()
sin, exp = np.sin, np.exp


def filt(x, cutoff, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, cutoff, btype=kind, fs=RATE, output='sos'), x)


def tone(t, f, kind, length, rng):
    """Articulation and timbre. The keyboard hammer and string bow use filtered noise."""
    p = TAU * f * t
    noise = rng.normal(size=len(t))
    attack, release = .006, .12
    if kind in ('felt', 'nylon'):
        piano = kind == 'felt'
        attack, release = (.004, .24) if piano else (.002, .11)
        # Two slightly detuned strings, with faster damping on the upper partials.
        weights = [1,.52,.24,.12,.08,.052,.032,.026,.018,.012] if piano else [1,.48,.19,.04,.095,.05,.016,.023]
        x = np.zeros_like(t)
        for i, a in enumerate(weights, 1):
            h = p*i*(1+(.000055 if piano else .000012)*i*i) + .27*i
            x += a*(sin(h)+.44*sin(h*1.0018)) * exp(-t*(.49+.0009*f+(.14 if piano else .4)*i**1.25))
        x += .24*filt(noise,2200)*exp(-t*46)
        x += .10*sin(p*.5)*exp(-t*16)
        x *= .74
    elif kind == 'keys':
        x = sin(p+.56*exp(-t*3.4)*sin(2*p)+.15*sin(6.996*p)*exp(-t*19))
        x = (.93*x+.19*sin(p*1.002)+.075*sin(p*2.005)*exp(-t*3)) * exp(-.84*t)
        x *= .94+.06*sin(4.36*TAU*t+.4)
        release = .26
    elif kind == 'glass':
        x = (sin(p)+.17*sin(2.003*p)*exp(-t*3.4)+.12*sin(3.97*p)*exp(-t*9))
        x *= exp(-t*1.62)*(.9+.1*sin(TAU*4.85*t))
        release = .4
    elif kind == 'wood':
        x = (sin(p)+.36*sin(3.98*p)*exp(-t*29)+.12*sin(7.95*p)*exp(-t*57))*exp(-t*6.8)
        x += filt(noise,2700)*.4*exp(-t*84)
        attack = .0016
    elif kind in ('bass','sub'):
        pick = kind == 'bass'
        p = p-.64*exp(-t*29)
        x = sin(p) + (.55 if pick else .32)*sin(2*p+.6)*exp(-t*1.7)
        x += (.30 if pick else .12)*sin(3*p+.2)*exp(-t*3)+.12*sin(4*p)*exp(-t*5)
        x = np.tanh(x*1.12)*exp(-t*(.89 if pick else .38))
        if pick:
            x += .17*filt(noise,1250)*exp(-t*27)
        attack, release = .009,.082
    elif kind == 'pluck':
        x = sin(p+(.22+1.22*exp(-t*14))*sin(2*p))*exp(-t*4.5)
        x += .21*sin(2.004*p+.3)*exp(-t*6.3)
        release = .095
    elif kind in ('bow','haze'):
        bow = kind == 'bow'
        attack, release = min(length*.39,.24 if bow else .65),(.39 if bow else .9)
        x = np.zeros_like(t)
        for detune in (-.0039,.0002,.0031):
            h = p*(1+detune)+rng.random()*TAU
            h += (.16 if bow else .05)*sin(TAU*rng.uniform(4.3,5.3)*t+rng.random()*TAU)*f/200
            h += .34*sin(TAU*rng.uniform(.18,.4)*t)
            for i in range(1,10 if bow else 5):
                x += sin(i*h+rng.random()*TAU) / i**(1.17 if bow else 1.84)
        x = filt(x,(1800 if bow else 1050))*.51*(.84+.16*sin(t*2.8+rng.random()*TAU))
        x += .04*filt(noise,[300,1700],'bandpass')
    else:
        raise ValueError(kind)
    env = (1-exp(-4*t/attack))*np.cos(np.clip((t-length)/release,0,1)*math.pi/2)**2
    return x*env


@lru_cache(None)
def drum(kind):
    rng = np.random.default_rng(820+sum(map(ord,kind)))
    t = np.arange(RATE*.7)/RATE
    n = rng.normal(size=t.size)
    if kind == 'kick':
        a = TAU*(54*t-1.37*exp(-t*42))
        x = np.tanh(1.38*(sin(a)+.20*sin(2*a))*exp(-t*11.4))+.16*filt(n,3000)*exp(-t*120)
    elif kind == 'brush':
        x = .58*filt(n,[1500,6900],'bandpass')*exp(-t*15)+.32*sin(TAU*183*t)*exp(-t*31)
    elif kind == 'rim':
        x = (.64*sin(TAU*441*t)+.32*sin(TAU*918*t)+.22*sin(TAU*1670*t))*exp(-t*45)
        x += .48*filt(n,[900,5600],'bandpass')*exp(-t*30)
    elif kind in ('hat','air'):
        x = filt(n,[4200,10600],'bandpass')*exp(-t*(56 if kind=='hat' else 17))
        if kind=='air':
            x *= 1-exp(-t*60)
    elif kind in ('tick','tock'):
        a = TAU*(1250 if kind=='tick' else 925)*t
        x = (.52*sin(a)+.23*sin(2.57*a)+filt(n,5600)*.55)*exp(-t*96)
    return x*(1-exp(-900*t))*np.minimum(1,(.7-t)*20)


class Score:
    def __init__(self, name, bars, bpm, meter, seed):
        self.name, self.meter, self.bars = name, meter, bars
        self.beat = 60/bpm
        self.frames = round(bars*meter*self.beat*RATE)
        self.dry = np.zeros((2,self.frames))
        self.wet = np.zeros_like(self.dry)
        self.rng = np.random.default_rng(seed)

    def mix(self, bar, pos, x, amp, pan, send, human=.008):
        start = round(((bar*self.meter+pos)*self.beat+self.rng.normal(0,human))*RATE)%self.frames
        theta = math.pi/4*(1+pan)
        amp *= self.rng.uniform(.928,1.07)
        for side, gain in enumerate((math.cos(theta),math.sin(theta))):
            y = x*(amp*gain)
            for bus,level in [(self.dry,1),(self.wet,send)]:
                if not level: continue
                count = min(self.frames-start,len(y))
                bus[side,start:start+count] += level*y[:count]
                if count<len(y): bus[side,:len(y)-count] += level*y[count:]

    def note(self, bar, pos, pitch, beats, voice, amp, pan=0, send=.18):
        length = beats*self.beat
        tail = {'haze':.9,'bow':.4,'keys':.26,'felt':.24,'glass':.4}.get(voice,.125)
        t = np.arange(round((length+tail)*RATE))/RATE
        freq = 440*2**((pitch-69)/12)
        x = tone(t, freq, voice, length, self.rng)
        self.mix(bar,pos,x,amp,pan,send,.004 if voice in ('bass','sub') else .011)

    def chord(self, bar, pos, notes, beats, voice, amp, spread=.019, send=.19):
        for i,n in enumerate(notes):
            self.note(bar,pos+i*spread,n,beats-i*spread,voice,amp*(1-.055*i),-.40+.8*i/(len(notes)-1),send)

    def hit(self,bar,pos,kind,amp,pan=0):
        self.mix(bar,pos,drum(kind),amp,pan,.025 if kind=='kick' else .15,.002 if kind=='kick' else .007)

    def phrase(self,bar,notes,voice,amp,pan=.11,send=.30):
        for i,(p,n,d) in enumerate(notes):
            self.note(bar,p,n,d,voice,amp*(1 if i%3==0 else .87),pan,send)

    def master(self, space):
        # Periodic convolution brings the tail of each instrument back into beat one.
        n = self.frames
        t = np.arange(int(space*RATE))/RATE
        audio = self.dry
        for c in range(2):
            impulse = self.rng.normal(size=len(t))*exp(-6.3*t/space)*(1-exp(-32*t))
            impulse = filt(impulse,[170,5200],'bandpass')
            impulse /= np.linalg.norm(impulse)
            for delay,gain in [(.031,.32),(.057,.2),(.12,.13)]:
                impulse[int((delay+c*.009)*RATE)] += gain
            ring = signal.oaconvolve(self.wet[c]*.74+self.wet[1-c]*.26,impulse)
            audio[c] += ring[:n]
            audio[c,:len(ring)-n] += ring[n:]
            audio[c] += .26*np.roll(self.wet[1-c],round(self.beat*(.75 if c else 1.5)*RATE))
        audio = filt(np.concatenate([audio[:,-RATE:],audio],axis=1),34,'highpass')[:,RATE:]
        rms = np.sqrt(ndimage.uniform_filter1d(np.mean(audio**2,axis=0),size=round(RATE*.35),mode='wrap').clip(1e-8))
        audio /= np.maximum(rms,np.median(rms))**.42
        audio = .84*np.tanh(audio*np.float64(.159)/np.sqrt(np.mean(audio*audio)))
        pcm = np.round(audio.T*32767).astype('<i2')
        if len(sys.argv)>1:
            out = Path(sys.argv[1])
            out.mkdir(parents=True,exist_ok=True)
            with wave.open(str(out/(self.name+'.wav')),'wb') as f:
                f.setparams((2,2,RATE,n,'NONE','NONE'))
                f.writeframes(pcm.tobytes())
        wrap = RATE//2
        data = np.concatenate([pcm[-wrap:],pcm,pcm[:wrap]])
        subprocess.run([FF,'-loglevel','error','-y','-f','s16le','-ar',str(RATE),'-ac','2','-i','-',
            '-c:a','libmp3lame','-b:a','112k','-joint_stereo','1','-write_xing','1',str(DEST/(self.name+'.mp3'))],
            input=data.tobytes(),check=True)
        print(self.name,n,n/RATE,'peak',round(float(np.max(abs(audio))),3),flush=True)


def skyline():
    # Morning Ledger. D major, light swing, two long breaths around a brighter middle eight.
    s = Score('morning-ledger',40,80,4,101)
    a = [(38,[54,57,61,64]),(37,[52,57,59,64]),(35,[54,57,61,62]),(33,[52,54,57,61]),
         (31,[50,54,57,59]),(30,[49,52,57,61]),(28,[50,54,55,59]),(33,[50,55,59,64])]
    b = [(31,[54,57,59,62]),(33,[52,55,59,61]),(30,[52,57,61,64]),(35,[54,57,61,62]),
         (28,[50,54,55,59]),(33,[55,59,61,64]),(38,[52,54,57,61]),(38,[54,57,59,62])]
    c = [(35,[54,57,61,62]),(37,[52,56,59,64]),(38,[54,57,61,64]),(40,[55,59,62,66]),
         (31,[50,54,57,59]),(35,[50,54,57,61]),(34,[50,53,57,60]),(33,[52,55,59,61])]
    for j,(root,ch) in enumerate(a+b+c+a+b[:6]+[a[4],a[7]]):
        block,k = divmod(j,8)
        s.chord(j,.02,ch,2.74 if k%2==0 else 3.45,'keys',.138,.024,.27)
        if k in (0,3,5,6) and block!=2:
            s.chord(j,2.81,ch[1:3],.8,'keys',.089)
        if block in (1,2,3) or k>=4:
            s.chord(j,.08,[ch[1],ch[-1],ch[0]+12],3.8,'haze',.065,.05,.38)
        s.note(j,0,root,2.4,'bass',.365,0,.043)
        if k!=7:
            s.note(j,2.56,root+12,.66,'bass',.196,0,.043)
            if k%2: s.note(j,3.56,root+7,.34,'bass',.183,0,.03)
        if block!=2 and (j>=4 and j<36):
            s.hit(j,0,'kick',.32)
            s.hit(j,2.55 if k%2 else 2,'kick',.225)
            for p in (1,3): s.hit(j,p,'brush',.145,-.13)
            for p in (.57,1.57,2.57,3.57):
                s.hit(j,p,'air' if k%4==3 and p>3 else 'hat',.061,.43)
        if block in (1,2,3) and k in (1,2,4,5,7):
            for p,i in [(.58,1),(1.58,2),(2,0),(3.58,3)]:
                s.note(j,p,ch[i]+12,.85,'nylon',.078,-.49,.33)
    hook = [(.54,62,.87),(1.56,64,.38),(2,69,1.22),(3.56,66,1.23)]
    for j in (0,24): s.phrase(j,hook,'glass',.208,.21,.41)
    for j,line in [
        (2,[(.52,64,.4),(1,62,1.42),(2.57,59,1.3)]),
        (4,[(1,59,.39),(1.56,62,1.36),(3,69,.54),(3.57,66,1.68)]),
        (6,[(.55,67,.8),(1.55,66,.48),(2,64,2.16)]),
        (9,[(.56,69,.82),(1.56,71,.4),(2,73,1.16),(3.54,69,.38)]),
        (11,[(0,66,1.36),(1.55,64,.4),(2,62,1.46)]),
        (13,[(1,64,.6),(2,67,.52),(2.57,69,.93),(3.57,66,2.04)]),
        (17,[(2,64,.47),(2.55,68,.84),(3.58,71,.4)]),
        (18,[(0,69,1.84),(2.54,66,1),(3.57,64,1.75)]),
        (20,[(1.57,62,.41),(2,66,.87),(3,69,1.23)]),
        (22,[(0,65,1.3),(1.56,62,.6),(2.57,60,1.16),(4,61,1.8)]),
        (26,[(1,71,.54),(1.56,69,.9),(2.57,66,.58),(3.55,64,1.68)]),
        (28,[(.56,62,.87),(1.55,64,.43),(2,69,1.1),(3.56,73,1.45)]),
        (30,[(.57,71,.85),(1.56,67,.37),(2,66,1.11),(3.56,64,1.47)]),
        (33,[(1,61,.51),(1.57,64,.9),(2.55,67,.4),(3,69,2.1)]),
        (36,[(0,67,1.18),(1.57,66,.39),(2,64,.85),(3,59,1.81)]),
        (38,[(2,62,.78),(3,59,1.45),(5,57,1.86)])]:
        s.phrase(j,line,'glass' if j<9 or 24<=j<32 else 'felt',.18 if j<9 or j>=24 else .225,.16,.39)
    s.master(2.3)


def tender():
    # Sealed Envelope. A Dorian. The bass anticipates the next downbeat.
    s = Score('sealed-envelope',40,100,4,302)
    a = [(33,[55,59,60,64]),(33,[54,57,60,64]),(38,[54,57,60,64]),(38,[53,57,60,64]),
         (29,[52,55,57,60]),(31,[53,57,59,62]),(33,[55,59,60,64]),(28,[50,56,59,65])]
    b = [(29,[52,55,57,60]),(31,[53,57,59,62]),(28,[50,55,59,62]),(33,[52,55,59,60]),
         (38,[53,57,60,64]),(35,[53,57,59,62]),(28,[50,57,59,64]),(28,[50,56,59,62])]
    chart = a+a[:6]+b[6:]+b+a+b[:4]+a[4:]
    for j,(root,ch) in enumerate(chart):
        block,k = divmod(j,8)
        thin = block==2 or j>=38
        bass = [(0,0,1.29),(1.75,7,.42),(2.5,12,.63),(3.52,7,.35)] if k%2==0 else [(0,0,.67),(.76,12,.68),(2,7,.4),(2.75,0,.84)]
        if thin: bass=[(0,0,1.64),(2.5,12,.7)]
        if k==7: bass=[(0,0,1.26),(2,12,.44),(2.76,7,.36),(3.5,12,.37)]
        for p,interval,d in bass:
            if root==35 and interval==7: interval=6
            s.note(j,p,root+interval,d,'bass',.42 if not p else .316,0,.045)
        for p,d in ([(0,2.7)] if thin else ([(.5,.49),(1.76,.57),(3.25,.55)] if k%2==0 else [(0,.84),(2.5,1)])):
            s.chord(j,p,ch,d,'keys',.15,.006,.18)
        if block in (2,3):
            s.chord(j,0,ch[:3],3.78,'haze',.084,.02,.34)
        if not thin:
            for p in ([0,1.75,2.5] if k%2==0 else [0,.75,2.5]):
                s.hit(j,p,'kick',.39 if not p else .265)
            for p in [1,3]:
                s.hit(j,p,'rim',.198,-.24)
                s.hit(j,p+.014,'brush',.16,.03)
            for m in range(8):
                s.hit(j,.5*m+(.03 if m%2 else 0),'air' if m==7 and k in (3,7) else 'hat',.061 if not m%2 else .089,.32)
            if k in (3,7): s.hit(j,3.775,'rim',.105,-.32)
        else:
            for p in [.53,1.53,2.53,3.53]: s.hit(j,p,'tick',.093,-.35)
            s.hit(j,2,'brush',.118)
        if block in (1,3,4) and k in (1,3,4,6):
            for p,i in [(.28,3),(1.26,2),(2.26,0),(3.04,1),(3.54,2)]:
                s.note(j,p,ch[i]+12,.37,'pluck',.092,-.38,.23)
    hook = [(.25,69,.4),(.76,71,.4),(1.5,76,.61),(2.52,72,.68),(3.5,69,.38)]
    lines = [hook,[(1.25,66,.42),(2,64,.45),(2.75,69,.62)],
        [(.5,66,.49),(1.27,69,.34),(1.78,72,.73),(3.25,76,.48)],
        [(0,74,1),(1.77,72,.35),(2.52,69,.71)],
        [(.25,69,.42),(.75,71,.46),(1.5,76,.8),(2.75,72,.85)],
        [(1,71,.43),(1.75,69,.38),(2.5,67,1.2)],
        [(.5,64,.34),(1.25,67,.43),(2,69,.67),(3.25,72,.49)],
        [(.75,71,.63),(1.75,68,.58),(2.52,64,.81)]]
    for j in (0,1,4,5,10,11,14,15,24,25,26,27,30,31,36,37):
        s.phrase(j,lines[j%8],'wood',.308,.17,.32)
        if j%8 in (0,4,6):
            s.phrase(j,lines[j%8],'nylon',.113,.03,.23)
    for j,m in [(8,[(1.5,64,.65),(2.5,67,.45),(3.25,69,1.52)]),
                (16,[(.5,69,.96),(1.75,71,.49),(2.5,76,.98),(3.75,74,1.24)]),
                (18,[(0,71,1.17),(1.75,67,.54),(2.5,64,1.42)]),
                (20,[(1,65,.6),(1.75,69,.57),(2.5,72,1.46)]),
                (22,[(.5,71,1.23),(2,69,.91),(3.5,68,1.54)]),
                (32,[(.5,69,.83),(1.75,72,.52),(2.5,76,1.16),(4,74,1.75)]),
                (34,[(1,67,.93),(2.5,71,.49),(3.25,69,1.43)])]:
        s.phrase(j,m,'keys',.21,.19,.36)
    s.master(1.34)


def liquidity():
    # Float. E minor, 3+3+2 accents over a steady quarter note. Ticks drop out after eight bars.
    s = Score('float',36,112.5,4,436)
    a = [(28,[52,55,59,66]),(28,[50,54,59,64]),(36,[52,55,59,62]),(33,[52,55,59,60]),
         (28,[50,55,59,64]),(31,[50,54,57,59]),(30,[52,57,60,64]),(35,[51,54,57,60])]
    b = [(36,[52,55,59,62]),(38,[54,57,60,64]),(35,[50,54,57,62]),(28,[52,55,59,64]),
         (33,[52,55,59,60]),(30,[52,57,60,64]),(35,[52,54,57,59]),(35,[51,54,57,59])]
    chart = a+a[:4]+b[:4]+b+a+b[4:]
    for j,(root,ch) in enumerate(chart):
        k = j%8
        quiet = 16<=j<22 or j>=34
        s.chord(j,0,ch,3.82,'haze',.083 if quiet else .069,.045,.35)
        for pos,semi,d in ([(0,0,2.53),(3,12,.5)] if quiet else [(0,0,1.12),(1.5,12,.55),(3,0,.76)]):
            s.note(j,pos,root+semi,d,'sub',.37 if pos==0 else .255,0,.02)
        if not quiet:
            for pos in ([0,1.5,3] if k%2==0 else [0,2.5]):
                s.hit(j,pos,'kick',.35 if not pos else .255)
            s.hit(j,2,'brush',.225,-.12)
            s.hit(j,2.015,'rim',.145,.1)
            if j<8 or j>=24:
                for i in range(4):
                    s.hit(j,i,'tick' if i%2 else 'tock',.126,(-1)**i*.32)
            if j>=4:
                for pos in [.5,1.5,2.5,3.5]: s.hit(j,pos,'hat',.054,.29)
                if k in (3,7): s.hit(j,3.75,'hat',.038,-.24)
        if 8<=j<16 or 22<=j<32:
            s.chord(j,.75,ch[:3],.63,'keys',.09,.014,.27)
            if k%2: s.chord(j,2.75,ch[1:],.6,'keys',.105,.014,.27)
        pattern = [(0,0),(.75,2),(1.5,1),(2.5,2),(3,3),(3.5,2)]
        if k%2: pattern=[(.5,2),(1,1),(1.5,0),(2.25,2),(3,1)]
        if quiet: pattern = [(0,1),(1.5,2),(3,3)]
        for p,i in pattern:
            s.note(j,p,ch[i],.68 if quiet else .415,'nylon' if quiet else 'pluck',.15 if i<3 else .128,-.34,.28)
    for j in (0,8,24):
        s.phrase(j,[(.5,64,.55),(1.25,66,.54),(2,71,1.06),(3.5,67,.86),
                    (5.5,66,.51),(6.25,64,.44),(7,59,.75)],'keys',.239,.21,.32)
    for j,line in [(2,[(1.5,67,.45),(2.25,71,.66),(3,74,.86),(4.5,72,.92),(6,71,1.02)]),
                   (6,[(1,69,1),(2.5,66,1),(4,63,1.15),(5.5,66,.94)]),
                   (12,[(0,72,.62),(.75,71,1.25),(2.5,67,1.13),(4,66,.41),(4.75,69,1.15),(7,64,.65)]),
                   (16,[(1,64,1),(2.5,66,.73),(3.5,71,1.38),(5.5,69,1)]),
                   (18,[(0,66,1.7),(2,62,1.15),(4.5,59,2.0)]),
                   (22,[(.5,64,1.25),(2,66,.88),(3,69,1),(4.5,66,1.25),(6,63,1.27)]),
                   (26,[(.5,71,.61),(1.25,74,.59),(2,76,1.08),(3.5,72,1.2),(5.5,71,1.28)]),
                   (28,[(.5,67,.51),(1.25,66,.64),(2,64,1.25),(4,62,1.3),(6.5,59,1.02)]),
                   (32,[(0,69,1.2),(1.5,71,.53),(2.25,72,1.02),(4,69,1.34),(6,66,.84)]),
                   (34,[(.5,64,1.4),(2,59,1.67),(4.5,63,1.9)])]:
        s.phrase(j,line,'glass' if j in (2,6,26,28) else 'felt',.146 if j in (2,6,26,28) else .226,.24,.36)
    s.master(1.75)


def blueprint():
    # Carbon Paper. 6/8, felt piano and divided strings in D minor.
    s = Score('carbon-paper',40,120,6,628)
    a = [(38,[53,57,60,64]),(36,[52,55,57,62]),(34,[50,53,57,60]),(33,[48,53,57,60]),
         (31,[50,53,57,58]),(38,[53,57,60,64]),(28,[50,55,58,62]),(33,[52,55,57,61])]
    b = [(34,[53,57,60,62]),(36,[52,55,58,62]),(33,[52,57,60,65]),(38,[53,57,60,64]),
         (31,[50,53,58,62]),(36,[52,55,58,62]),(29,[52,57,60,65]),(33,[52,55,57,61])]
    c = [(38,[53,57,60,64]),(37,[52,55,57,61]),(36,[52,55,57,60]),(35,[50,53,57,59]),
         (34,[50,53,57,62]),(33,[48,53,57,60]),(31,[50,53,57,58]),(33,[52,55,57,61])]
    for j,(root,ch) in enumerate(a+b+c+b[:4]+a[4:]+a):
        block,k = divmod(j,8)
        still = j<4 or 16<=j<20 or j>=36
        s.note(j,0,root,3.92,'felt',.27,-.20,.39)
        s.note(j,.07,root+12,2.78,'felt',.105,-.21,.43)
        idx = [(1,0),(2,1),(3,2),(5,1)] if k%2==0 else [(1,1),(2,2),(3,0),(4,2)]
        if k in (3,7) or still: idx=[(1,0),(2,1),(3,2)]
        for p,i in idx:
            s.note(j,p,ch[i],1.73,'felt',.124 if p!=3 else .14,-.31,.43)
        if j>=2:
            s.note(j,.03,root+12,5.65,'bow',.112,-.1,.43)
        if not still:
            s.chord(j,.07,ch[1:],5.94,'bow',.072 if block==1 else .082,.08,.42)
            s.note(j,0,root,4.9,'haze',.12,.05,.38)
        if 24<=j<32:
            s.note(j,3,root,1.94,'felt',.145,-.13,.35)
            s.note(j,.3,ch[-1]+12,5.37,'bow',.054,.38,.40)
    line = [(0,62,1.7),(2,64,.92),(3,69,2.52),(6,65,1.76),(8,64,.94),(9,62,2.48)]
    for j in (0,16,32):
        s.phrase(j,line,'felt',.27,.21,.42)
    for j,notes in [
        (2,[(1,60,1.6),(3,62,2.67),(6,57,3.72)]),
        (4,[(0,58,1.67),(2,62,.8),(3,65,2.58),(6,69,2.59),(9,64,2.19)]),
        (6,[(0,62,2.45),(3,58,2.55),(6,61,4.76)]),
        (8,[(1,65,1.8),(3,69,1.63),(5,72,1.06),(6,70,1.97),(8,67,.88),(9,64,2.51)]),
        (10,[(0,65,2.53),(3,60,2.52),(6,62,4.37)]),
        (12,[(0,67,1.92),(2,69,.97),(3,70,2.19),(6,67,1.88),(8,65,.9),(9,64,2.25)]),
        (14,[(0,65,2.72),(3,69,2.2),(6,64,1.82),(8,62,.83),(9,61,2.64)]),
        (18,[(0,60,2.1),(3,57,2.4),(6,59,1.96),(9,62,2.35)]),
        (20,[(0,65,1.81),(2,64,.89),(3,62,2.55),(6,60,3.86)]),
        (22,[(1,58,1.64),(3,62,2.28),(6,64,1.6),(8,61,2.57)]),
        (24,[(0,70,1.67),(2,72,.87),(3,77,2.69),(6,74,1.83),(8,72,.8),(9,70,2.45)]),
        (26,[(0,69,2.5),(3,65,2.41),(6,64,1.82),(8,65,.9),(9,69,2.44)]),
        (28,[(0,70,2.49),(3,67,2.01),(5,65,.88),(6,64,1.83),(8,62,2.89)]),
        (30,[(0,58,2.34),(3,62,2.31),(6,61,3.92)]),
        (34,[(1,65,1.7),(3,62,2.45),(6,60,1.9),(9,57,2.68)]),
        (36,[(0,58,1.61),(2,60,.9),(3,62,2.43),(6,57,3.81)]),
        (38,[(0,55,2.68),(3,58,2.41),(6,57,3.82)])]:
        s.phrase(j,notes,'felt',.247,.23,.43)
    s.master(3.35)


if __name__ == '__main__':
    skyline()
    tender()
    liquidity()
    blueprint()
