"""Cut the photo into fabric (R), trim (G) and background (B).

usage: python mask.py source.jpg mask_top.png

Plain colour thresholds plus morphology, tuned by hand for this one photo:
a dark navy top with green piping on a grey studio wall.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
src, OUT = sys.argv[1:3]
im=np.asarray(Image.open(src).convert('RGB')).astype(float)
r,g,b=im[...,0],im[...,1],im[...,2]; H,W=r.shape
lum=(0.2126*r+0.7152*g+0.0722*b)/255
cand=(r-b<22)&(b-r<11)&(lum>0.095)&(np.abs(g-(r+b)/2)<18)
yy,xx=np.mgrid[0:H,0:W]
cand|=(lum<0.1)&(b-r<11)&(r-b<22)&((xx>1530)|(xx<140))
lab,n=nd.label(cand)
border=set(np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]))-{0}
bg=np.isin(lab,list(border))
bg=nd.binary_opening(bg,iterations=2)
pipe=(g-r>28)&(g-b>12)&~bg
pipe=nd.binary_dilation(pipe,iterations=1)
navy=(b-r>5)&(lum<0.45)&~bg&~pipe
lab2,n2=nd.label(navy); sizes=nd.sum(navy,lab2,range(1,n2+1))
keep=np.isin(lab2,1+np.where(sizes>3000)[0])
keep|=(lum<0.16)&~bg&~pipe&(yy>600)&(yy<765)&(xx>400)&(xx<1250)&(r-b<30)
top=nd.binary_closing(keep,iterations=4)
top=nd.binary_fill_holes(top)&~pipe&~bg
ln=(yy>590)&(yy<700)&(xx>409+np.clip(yy-650,0,99)*.95)&(xx<1272-np.clip(yy-653,0,99)*.95)&(r-b<14)&(lum<.2)&~pipe
top|=ln;bg&=~ln
def soft(m,rad): return np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rad)))
out=np.stack([soft(top,1.2),soft(pipe,0.8),soft(bg,1.8)],-1)
Image.fromarray(out).save(OUT)
print('bg%',bg.mean(),'top%',top.mean(),'pipe%',pipe.mean())
