import numpy as np, wave
SR=44100; D=15.0; n=int(SR*D); t=np.arange(n)/SR; out=np.zeros(n)
rng=np.random.default_rng(1)
def add(sig,at):
    i=int(at*SR); j=min(n,i+len(sig)); out[i:j]+=sig[:j-i]
def env(L,a,dcy):
    tt=np.arange(int(L*SR))/SR; return np.minimum(tt/a,1)*np.exp(-tt/dcy),tt
# clock ticks 0.6-5.0
for k,at in enumerate(np.arange(0.6,5.0,0.5)):
    e,tt=env(0.05,0.0005,0.008); f=2600 if k%2==0 else 2100
    add(e*np.sin(2*np.pi*f*tt)*0.35+e*rng.normal(0,1,len(tt))*0.15,at)
# fast ticks during roll
for at in np.arange(4.8,6.2,0.06):
    e,tt=env(0.03,0.0005,0.005); add(e*np.sin(2*np.pi*3200*tt)*0.15,at)
# riser 3.9-5.6
L=1.7; e,tt=env(L,L,99); x=tt/L
sw=np.sin(2*np.pi*np.cumsum(200+1400*x**2)/SR)*0.12*x**2
nz=rng.normal(0,1,len(tt)); nz=np.convolve(nz,np.ones(6)/6,'same')*0.25*x**3
add(sw+nz,3.9)
# impact 5.6
e,tt=env(2.5,0.004,0.6); add(np.sin(2*np.pi*(48+40*np.exp(-tt*8))*tt)*e*0.9,5.6)
e2,tt2=env(0.6,0.001,0.12); add(rng.normal(0,1,len(tt2))*e2*0.3,5.6)
# pad from 5.6
pad=np.zeros(n); fade=np.clip((t-5.6)/1.5,0,1)*np.clip((D-t)/1.2,0,1)
for fq in [110,164.81,220,261.63,329.63]:
    pad+=np.sin(2*np.pi*fq*t+np.sin(2*np.pi*0.2*t))*0.05
out+=pad*fade*(1+0.15*np.sin(2*np.pi*2*t))
# soft whoosh 9.0 + hit 9.85
L=0.85; e,tt=env(L,L*0.9,99); add(np.convolve(rng.normal(0,1,len(tt)),np.ones(12)/12,'same')*(tt/L)**2*0.3,9.0)
e,tt=env(1.5,0.003,0.4); add(np.sin(2*np.pi*65*tt)*e*0.5,9.85)
# pulse bass in present
for at in np.arange(6.4,14.4,0.5):
    e,tt=env(0.3,0.003,0.09); add(np.sin(2*np.pi*55*tt)*e*0.35,at)
out*=np.clip((D-t)/0.6,0,1)
out=out/np.max(np.abs(out))*0.89
st=np.stack([out,out],1)
w=wave.open("work/audio.wav","wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((st*32767).astype(np.int16).tobytes()); w.close()
