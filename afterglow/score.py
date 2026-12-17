import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
R=48000;N=R*12;mix=np.zeros((N,2));rng=np.random.default_rng(42)
def add(a,y,pan=0):
 i=int(round(a*R));idx=(i+np.arange(len(y)))%N
 mix[idx]+=y[:,None]*np.sqrt([1-pan,1+pan])
def tm(d):return np.arange(round(d*R))/R
def note(a,n,amp,pan=0,pad=False):
 t=tm(3.6);x=2*np.pi*440*2**((n-69)/12)*t
 if pad:y=(np.sin(x)+np.sin(x*1.003))*.5*(1-np.exp(-t*5))*np.exp(-t*1.25)
 else:y=(np.sin(x+.88*np.sin(2*x)*np.exp(-t*6))+.17*np.sin(3.01*x)*np.exp(-t*4))*np.exp(-t*2.9)*(1-np.exp(-t*190))
 add(a,amp*y,pan)
for j,(bass,notes) in enumerate([(38,[54,57,61,64]),(35,[54,57,62,66]),(31,[55,59,62,66]),(33,[52,57,61,64]),(30,[54,57,61,64])]):
 a=2.4*j
 for k,n in enumerate(notes):note(a+.025*k,n,.058,.46*(-1)**k,True)
 for k,n in enumerate([[78,76,73],[74,73,69],[71,74,78],[76,73,69],[73,76,81]][j]):
  note(a+[0,.9,1.5][k],n,.145,.25*(-1)**k);note(a+[0,.9,1.5][k]+.45,n,.038,-.5*(-1)**k)
 if not j:continue
 for beat in [0,.9,1.8]:
  t=tm(.48);add(a+beat,.17*np.sin(2*np.pi*(49*t+2.6*(1-np.exp(-36*t))))*np.exp(-10*t))
  t=tm(.75);x=2*np.pi*440*2**((bass-69)/12)*t;add(a+beat,.16*(np.sin(x)+.23*np.sin(2*x))*np.exp(-3*t)*(1-np.exp(-24*t)))
 for beat in [.6,1.8]:
  t=tm(.35);add(a+beat,.035*sosfilt(butter(2,[.06,.37],btype='bandpass',output='sos'),rng.normal(size=len(t)))*np.exp(-20*t))
 for k in range(8):
  t=tm(.13);add(a+k*.3,.009*np.diff(rng.normal(size=len(t)+1))*np.exp(-48*t),.4*(-1)**k)
note(9.6,78,.12);note(9.9,81,.09);note(10.5,85,.07);
for a in [2.4,4.8,7.2,9.6]:
 t=tm(.86);add(a-.56,.05*sosfilt(butter(2,[.025,.17],btype='bandpass',output='sos'),rng.normal(size=len(t)))*np.exp(-abs(t-.56)*9))
mix=np.tanh(mix*1.85);write('public/love.wav',R,(mix*30200).astype('int16'))
