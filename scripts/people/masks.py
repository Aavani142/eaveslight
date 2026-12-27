# Marks skin (red), hair or top (green) and bottoms (blue) in each texture, and measures their average colour.
import numpy as np, json, sys
from PIL import Image, ImageFilter
from scipy import ndimage as nd
S=sys.argv[1]; R=512; NAMES=sys.argv[2:]
BARE={'Female_Adult_11':(3,2),'Female_Adult_12':(3,2),'Female_Adult_15':(3,2),'Female_Adult_17':(1,),'Male_Adult_16':(1,)}
NECK=('Female_Adult_11','Female_Adult_12','Female_Adult_15','Female_Adult_17')
def lin(a): a=a/255.; return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def load(p): return np.asarray(Image.open(p).convert('RGB').resize((R,R),Image.LANCZOS)).astype(float)
def feat(L): s=L.sum(-1)+.02; return np.stack([np.log(s)*.55,L[...,0]/s*4,L[...,2]/s*4],-1)
def soft(x,a,b): return np.clip((x-a)/(b-a),0,1)
def blur(m,s): return nd.gaussian_filter(m,s)
info={}
for n in NAMES:
    z=np.load(f'{S}/maps_{n}.npz'); Y,X=np.mgrid[0:R,0:R]/R
    # head
    L=lin(load(f'{S}/tex/{n}_head_color.png')); m=z['head']; on=m[...,8]>0; f=feat(blur(L,(1,1,0)))
    skinref=np.median(f[int(.44*R):int(.5*R),int(.4*R):int(.54*R)].reshape(-1,3),0)
    crown=on&(Y<.2)&((X<.3)|(X>.66)); hairref=np.median(f[crown],0)
    ax=hairref-skinref; t=((f-skinref)@ax)/(ax@ax); hair=soft(t,.38,.72)
    face=np.exp(-(((X-.47)/.17)**4+((Y-.31)/.11)**4)); neck=soft(Y,.44,.5)*(X>.03)*(Y<.62)
    pale=np.linalg.norm(ax)<.75
    if pale:
        wide=soft(blur(t,6),.3,.55); above=soft(.42-Y,0,.05); hair=np.maximum(hair,wide*above)*(1-np.clip(face*1.4,0,1)*.95)
    hair*=1-neck*.92
    low=(Y>.6); hair=np.where(low&(X>.36),np.where(m[...,2]>(1.56 if n[0]=='F' else 1.6),1,hair),hair)
    if n=='Female_Adult_15': hair=np.where(low&(X>.33),1,hair)
    inner=(X<.37)&(Y>.62)&~((m[...,2]>0)&(m[...,2]<(1.475 if n[0]=='F' else 1.545)))
    lips=0; hair=blur(hair,.8); skin=1-hair
    if n=='Female_Adult_11': skin=np.where(Y<.09,0,skin)
    if n=='Female_Adult_12': skin=np.where((X>.45)&(X<.6)&(Y>.76),0,skin); hair=np.where((X>.45)&(X<.6)&(Y>.76),0,hair)
    skin=np.where(inner,0,skin); hair=np.where(inner,0,hair)
    Image.fromarray((np.stack([skin,hair,0*hair],-1)*255).astype('uint8')).save(f'{S}/parts/{n}_head_mask.webp',quality=88)
    mean=lambda w: [round(float(v),4) for v in (L*w[...,None]).sum((0,1))/max(w.sum(),1)]
    d=info[n]={'head':{'skin':mean((skin>.9)&on&(Y>.25)&(Y<.55)&(X>.3)&(X<.64)),'hair':mean((hair>.9)&on)}}
    if 'opacity' in z.files:
        a=np.asarray(Image.open(f'{S}/tex/{n}_opacity_color.png').convert('RGBA').resize((R,R))).astype(float); d['head']['strands']=[round(float(v),4) for v in (lin(a[...,:3])*(a[...,3:]>200)).sum((0,1))/max((a[...,3]>200).sum(),1)]
    # outfit
    L=lin(load(f'{S}/tex/{n}_body_color.png')); m=z['body']; on=m[...,8]>0; f=feat(blur(L,(1,1,0))); hand,arm,leg,thigh,torso=[m[...,3+i] for i in range(5)]
    ref=np.median(f[on&(hand>.95)],0); dist=np.linalg.norm((f-ref)*np.array([.8,1.5,1.5]),axis=-1); like=1-soft(dist,.45,.8)
    ok=soft(hand,.3,.6); lab,k=nd.label(on)
    if n[0]=='F':
        for i in range(1,k+1):
            q=lab==i
            if hand[q].mean()<.35: ok[q]=0
    bare=1-soft(np.linalg.norm((f-ref)*np.array([.5,1,1]),axis=-1),.5,.9); like=np.where(leg+thigh>.5,bare,like)
    for b_ in BARE.get(n,()): ok=np.maximum(ok,{1:arm,2:leg,3:thigh}[b_]>.2)
    if n in BARE and 1 not in BARE[n]: pass
    if n in NECK: ok=np.maximum(ok,(m[...,2]>1.22)&(np.abs(m[...,0])<.12))
    skin=like*ok*on; skin=nd.median_filter(skin,5); skin=blur(skin,.7)
    top=np.zeros((R,R)); bot=np.zeros((R,R)); log=[]
    for i in range(1,k+1):
        q=lab==i
        if q.sum()<60: continue
        h=m[...,2][q]; hz=h.mean(); lo,hi=h.min(),h.max(); legy=(leg+thigh)[q].mean()
        c='shoe' if hz<.17 else 'bottom' if hz<.93 and legy>.4 else 'top'
        log.append((c,int(q.sum()),round(float(hz),2),round(float(legy),2)))
        if c=='top': top[q]=1
        if c=='bottom': bot[q]=1
    foot=m[...,2]<.1; bot[foot]=0
    if n in ('Female_Adult_11','Female_Adult_15'): bot[(m[...,2]<.5)&~((n=='Female_Adult_15')&(Y>.5)&(Y<.72))]=0 # boots, but not the hem of the skirt
    top=blur(top,.5)*(1-skin); bot=blur(bot,.5)*(1-skin)
    Image.fromarray((np.stack([skin,top,bot],-1)*255).astype('uint8')).save(f'{S}/parts/{n}_body_mask.webp',quality=88)
    d['body']={'skin':mean((skin>.9)&on),'top':mean((top>.9)&on),'bottom':mean((bot>.9)&on)}
    print(n,'pale' if pale else '',round(float(np.linalg.norm(ax)),2),log[:9])
json.dump(info,open(f'{S}/parts/info.json','w'))
