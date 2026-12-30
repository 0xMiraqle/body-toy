"""Grow the torso downwards, from 1672x941 to 1672x1882.

usage: python extend.py source.jpg mask_top.png body.jpg mask.png

The photo stops under the ribs. This draws the rest: waist and hips that carry on
the slope of the last rows, skin with grain sampled from the photo, forearms, and
a high-waisted skirt whose brightness matches the top so the shader can dye both.
"""
import numpy as np,sys
from PIL import Image
from scipy import ndimage as nd
src,msk,out,mout=sys.argv[1:5]
im=np.asarray(Image.open(src).convert('RGB')).astype(float);mk=np.asarray(Image.open(msk).convert('RGB')).astype(float)
H,W=im.shape[:2];N=H
def edges(y):
    b=mk[y,:,2]>128;c=W//2
    l=c
    while l>0 and not b[l]: l-=1
    r=c
    while r<W-1 and not b[r]: r+=1
    return l,r
l0,r0=edges(H-3);l1,r1=edges(H-43)
sl=(l0-l1)/40.;sr=(r0-r1)/40.
print('edges',l0,r0,'slope',sl,sr)
t=np.arange(N)
def flare(s,amax):  # continue with same slope, ease to hip width
    return amax*(1-np.exp(-abs(s)*t/amax))*np.sign(s)
L=l0+flare(sl,95.);R=r0+flare(sr,95.)
# colour of the last clean skin row, blurred
base=nd.gaussian_filter(im[H-26:H-4],(6,5,0)).mean(0)
hf=im[H-140:H-8]-nd.gaussian_filter(im[H-140:H-8],(5,5,0))   # skin micro texture
hf=np.concatenate([hf[::-1],hf],0)
ext=np.zeros((N,W,3));em=np.zeros((N,W,3))
xs=np.arange(W)
BAND0,BANDH=96,74
nb=mk[H-4,:,2]<128
la=np.where(nb&(np.arange(W)<l0-6))[0];ra=np.where(nb&(np.arange(W)>r0+6))[0]
ARMS=[(la.min(),la.max(),-1),(ra.min(),ra.max(),1)];print('arms',ARMS)
abase=nd.gaussian_filter(im[H-14:H-2],(4,3,0)).mean(0)
rng=np.random.default_rng(3)
fab=rng.normal(0,1,(N,W));fab=nd.gaussian_filter(fab,(.7,1.4));fab/=fab.std()
fold=nd.gaussian_filter(rng.normal(0,1,(N,W)),(16,90));fold/=fold.std()
for y in range(N):
    u=(xs-L[y])/(R[y]-L[y]);sx=l0+u*(r0-l0)
    inside=np.clip(np.minimum(xs-L[y],R[y]-xs)/1.6+.5,0,1)
    arm=(sx<l0-0.0)|(sx>r0)
    skin=np.stack([np.interp(np.clip(sx,l0+9,r0-9),xs,base[:,c]) for c in range(3)],-1)+hf[y%len(hf)]*(.8*np.clip((np.minimum(u,1-u)-.07)/.05,0,1))[:,None]
    # waist crease shadow above the band
    curve=26*(1-(2*u-1)**2)        # waistband dips in the middle
    yb=y-(BAND0+curve)
    skin*= (1-.38*np.exp(-np.clip(-yb,0,None)/9.))[:,None]
    q=np.clip(u,0,1);cyl=np.clip(np.sin(np.pi*q),0,1)**.55
    key=.62+.5*np.exp(-((q-.27)/.2)**2)+.22*np.exp(-((q-.74)/.17)**2)
    Lm=.082*cyl*key*(1-.25*np.clip(y/N,0,1))
    Lm*=1+.10*fab[y]+.07*fold[y]*np.clip((yb-BANDH)/40,0,1)
    seam=np.exp(-((yb-BANDH)/3.)**2);Lm*=1-.5*seam
    navy=np.stack([Lm*.55,Lm*.95,Lm*2.0],-1)*255*1.05
    trim=np.clip(4.2-np.abs(yb-4),0,1)
    green=np.array([34,150,78])*(.45+.62*cyl*key)[:,None]*(1+.05*fab[y])[:,None]
    a=np.clip(yb,0,1)[:,None]
    c=skin*(1-a)+navy*a;c=c*(1-trim[:,None])+green*trim[:,None]
    # arms: simply carry the last row on, softened
    side=np.stack([nd.gaussian_filter1d(im[H-4,:,k],3) for k in range(3)],-1)
    ext[y]=c*inside[:,None]+side*(1-inside[:,None])
    armm=np.zeros(W)
    for (p0,p1,sg) in ARMS:
        w0=p1-p0;f=min(1,y/560.);ww=w0*(1-.36*f*f*(3-2*f))*(1+.035*np.sin(np.pi*min(1,y/300.)))
        mid=(p0+p1)/2+sg*46*(1-np.exp(-y/120.))
        ua=(xs-(mid-ww/2))/ww;ins=np.clip(np.minimum(ua,1-ua)*ww/1.8+.5,0,1)
        sxa=p0+np.clip(ua,.035,.965)*w0
        col=np.stack([np.interp(sxa,xs,abase[:,k]) for k in range(3)],-1)+hf[y%len(hf)][np.clip(560+(xs-int(mid)),470,1150).astype(int)]*(.7*np.clip((np.minimum(ua,1-ua)-.05)/.1,0,1))[:,None]
        col*=1-.12*np.exp(-((y-60)/50.)**2)*np.exp(-((ua-.5)/.3)**2)[:,None]
        side=side*(1-ins[:,None])+col*ins[:,None];armm=np.maximum(armm,ins)
    ext[y]=c*inside[:,None]+side*(1-inside[:,None])
    legs=a[:,0]*(1-trim)*inside
    bm=255*(1-np.maximum(inside,armm))
    em[y,:,0]=legs*255;em[y,:,1]=trim*inside*255;em[y,:,2]=bm
# blend seam
k=10
o=np.concatenate([im,ext],0);m=np.concatenate([mk,em],0)
sm=nd.gaussian_filter(o[H-30:H+30],(5,1,0));wgt=np.exp(-((np.arange(60)-30)/9.)**2)[:,None,None]
o[H-30:H+30]=o[H-30:H+30]*(1-wgt)+(sm+np.concatenate([hf[:30],hf[:30]],0)*.7)*wgt
Image.fromarray(np.clip(o,0,255).astype('uint8')).save(out,quality=86,optimize=True)
Image.fromarray(np.clip(m,0,255).astype('uint8')).save(mout,optimize=True)
