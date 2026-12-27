"""Cuts Haidar's caricature into the parts the animation moves (see README.md).
   python3 tools/brand/man/cut.py            reads figure.webp, writes small/*.webp and place.json beside this file
Everything is made at the size of the picture he gave (1199 x 1312), then saved small. Needs numpy, scipy, opencv and Pillow."""
import cv2, numpy as np, json, os, sys
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
HERE=os.path.dirname(os.path.abspath(__file__)); M=cv2.imread(HERE+'/figure.webp',cv2.IMREAD_UNCHANGED).astype(np.float32); H,W=M.shape[:2]; S4=4
INK=(15,7,5)  # b g r
hexc=lambda h:tuple(int(h[i:i+2],16) for i in (5,3,1))
def poly(pts,shape=(H,W)):  # antialiased mask 0..1
    m=np.zeros((shape[0]*S4,shape[1]*S4),np.uint8); cv2.fillPoly(m,[np.round(np.array(pts,np.float64)*S4).astype(np.int32)],255); return cv2.resize(m,(shape[1],shape[0]),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def stroke(pts,w,closed=False,taper=False,shape=(H,W)):
    m=np.zeros((shape[0]*S4,shape[1]*S4),np.uint8); q=np.round(np.array(pts,np.float64)*S4).astype(np.int32)
    if taper:
        n=len(q)
        for i in range(n-1):
            t=(i+.5)/(n-1); cv2.line(m,tuple(int(v) for v in q[i]),tuple(int(v) for v in q[i+1]),255,max(1,int(w*S4*np.sin(np.pi*min(1,max(.04,t)))**.6)),cv2.LINE_AA)
    else: cv2.polylines(m,[q],closed,255,int(round(w*S4)),cv2.LINE_AA)
    return cv2.resize(m,(shape[1],shape[0]),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def curve(pts,n=14,closed=False):  # smooth line through the points
    p=np.array(pts,np.float64); k=len(p); out=[]
    R=range(k) if closed else range(k-1)
    for i in R:
        a,b,c,d=(p[(i-1)%k],p[i],p[(i+1)%k],p[(i+2)%k]) if closed else (p[max(i-1,0)],p[i],p[i+1],p[min(i+2,k-1)])
        for t in np.linspace(0,1,n,endpoint=False): out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    if not closed: out.append(p[-1])
    return np.array(out)
def over(img,mask,color):  # paint a colour (or picture) on an rgba picture
    c=color if isinstance(color,np.ndarray) else np.array(color,np.float32); a=img[...,3]/255; na=mask+a*(1-mask); 
    img[...,:3]=np.where(na[...,None]>0,(c*mask[...,None]+img[...,:3]*(a*(1-mask))[...,None])/np.maximum(na,1e-4)[...,None],0); img[...,3]=na*255; return img
def membrane(img,mask):  # fills a hole with the smooth skin around it
    ys,xs=np.where(mask); idx=-np.ones(mask.shape,int); idx[ys,xs]=np.arange(len(ys)); n=len(ys); r,c,v=[np.arange(n)],[np.arange(n)],[np.full(n,4.)]; rhs=np.zeros((n,3))
    for dy,dx in((0,1),(1,0),(0,-1),(-1,0)):
        j=idx[ys+dy,xs+dx]; q=j>=0; r.append(np.arange(n)[q]);c.append(j[q]);v.append(np.full(q.sum(),-1.)); rhs[~q]+=img[ys+dy,xs+dx][~q][:,:3]
    A=coo_matrix((np.concatenate(v),(np.concatenate(r),np.concatenate(c))),shape=(n,n)).tocsc(); o=img.copy()
    for k in range(3): o[ys,xs,k]=spsolve(A,rhs[:,k])
    return o
# specks of the old background beside his left ear and glasses
sp=np.zeros((H,W),bool); sp[100:215,452:470]=True; lum=M[...,:3].mean(2); bad=sp&(lum>150)&(M[...,3]>0); bad=nd.binary_dilation(bad,iterations=1)&sp; M[bad,3]=0
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# ---------------------------------------------------------------- the head
jaw=[(735,262),(712,262),(703,258),(698,272),(694,287),(684,302),(664,323),(642,344),(622,357),(600,364),(580,367),(556,363),(538,356),(524,346),(512,334),(503,322),(485,316),(440,300)]
hm=poly([(0,0),(W,0),(W,262)]+jaw+[(0,300)])
head=M.copy(); head[...,3]*=hm
# ---------------------------------------------------------------- the body, with the neck carried up behind the chin
body=M.copy(); body[...,3]*=1-poly([(0,0),(W,0),(W,250)]+[(x,y+5) for x,y in jaw]+[(0,290)])
neck=[(506,250),(700,250),(696,285),(691,327),(640,368),(577,403),(530,378),(512,352),(508,320)]
nk=np.zeros((H,W,4),np.float32); over(nk,poly(neck),hexc('#7d3a20')); over(nk,stroke([(506,250),(508,320),(511,350)],6),INK); over(nk,stroke([(701,250),(695,290),(689,327)],6),INK)
a=body[...,3:]/255; nk[...,:3]=nk[...,:3]*(1-a)+body[...,:3]*a; nk[...,3]=np.maximum(nk[...,3],body[...,3]); body=nk
# ---------------------------------------------------------------- the body with his right arm taken away: the jacket hangs at his side
free=body.copy(); seam=curve([(336,455),(324,476),(318,505),(318,545),(323,590),(328,640),(330,700),(333,760),(336,820),(338,862)])
side=curve([(338,862),(326,905),(312,960),(298,1020),(285,1090),(272,1160),(262,1212),(254,1246)])
hem=curve([(254,1246),(262,1256),(300,1266),(340,1266),(372,1258)]); front=curve([(372,1258),(371,1200),(369,1130),(367,1060),(368,1005),(363,985)])
gone=poly([(0,380),(336,446)]+[tuple(p) for p in seam]+[tuple(p) for p in side]+[tuple(p) for p in hem]+[(372,1290),(330,1312),(0,1312)]); free[...,3]*=1-gone
# his trousers behind the jacket, down to the end of the picture
leg=[(300,1240),(372,1240),(372,1312),(333,1312),(318,1290)]; 
over(free,poly([(296,1200),(380,1200),(380,1312),(326,1312),(312,1270)]),hexc('#19337d')); over(free,stroke([(306,1240),(318,1290),(327,1316)],6),INK)
flap=np.r_[side,hem,front,[(352,960),(345,900)]]; fm=poly(flap); over(free,fm,hexc('#19337d'))
over(free,poly(np.r_[curve([(366,1000),(360,1060),(358,1150),(360,1262)]),[(374,1262),(374,1000)]])*fm,hexc('#0f2058'))
over(free,poly(curve([(330,905),(322,980),(312,1050),(318,1130),(306,1200),(300,1262),(322,1264),(330,1180),(336,1090),(330,1010),(338,930)],closed=True))*fm,hexc('#0b1a4c'))
over(free,poly(curve([(334,880),(318,960),(303,1030),(288,1105),(276,1165),(262,1240),(272,1246),(290,1160),(304,1085),(318,1010),(332,930)],closed=True))*fm,hexc('#2a4699'))
over(free,poly(curve([(345,1100),(338,1160),(344,1230),(350,1258),(356,1258),(352,1180)],closed=True))*fm,hexc('#2a4699'))
over(free,stroke(np.r_[side,hem,front],6.5),INK); over(free,stroke(seam,6),INK)
# ---------------------------------------------------------------- his arm: the sleeve he drew on the other side, turned over
flip=M[:,::-1].copy(); X=lambda x:W-1-x
def piece(edge,ink,extra=()):
    p=np.zeros((H,W,4),np.float32); m=poly(edge); p[...,:3]=flip[...,:3]; p[...,3]=m*255
    for e,c,wd in extra: over(p,(poly(e) if wd is None else stroke(e,wd))*m,c)
    for e in ink: over(p,stroke(e,7),INK)
    return p
up=[(851,872),(850,800),(846,720),(844,640),(846,570),(855,515),(870,472),(888,440),(906,429),(924,437),(938,462),(947,498),(949,520),(966,560),(971,592),(969,618),(984,646),(986,676),(998,730),(1008,790),(1016,830),(1012,872),(985,905),(935,915),(885,905)]
upc=curve(up,closed=True); upc[:,0]=X(upc[:,0])
upper=piece(upc,[np.r_[upc,[upc[0]]]],[(np.array([(X(x),y) for x,y in [(840,828),(1030,828),(1030,930),(840,930)]]),hexc('#122a6e'),None)])
fo=[(866,872),(862,836),(872,806),(905,790),(955,785),(1003,797),(1021,830),(1018,882),(994,926),(962,1000),(931,1056),(908,1108),(879,1168),(862,1132),(835,1101),(800,1079),(769,1077),(784,1046),(806,1008),(832,968),(850,920)]
foc=curve(fo,closed=True); foc[:,0]=X(foc[:,0])
i0=int(np.argmin(np.hypot(foc[:,0]-X(1018),foc[:,1]-882))); fore=piece(foc,[np.r_[foc[i0:],[foc[0]]]])  # no line round the elbow, so the two parts of the sleeve join
S=(X(905),500); E=(X(940),846); C=(X(826),1118)
# ---------------------------------------------------------------- the face: skin alone, then everything that moves on it
skin=head.copy()
glass=[(462,158),(470,148),(480,130),(500,126),(556,126),(566,140),(582,140),(592,124),(606,122),(652,122),(676,146),(692,158),(690,176),(676,180),(674,206),(664,216),(612,216),(618,228),(612,242),(628,250),(640,276),(632,292),(606,290),(600,304),(566,312),(550,304),(544,290),(524,292),(514,284),(518,262),(536,244),(534,232),(544,214),(490,216),(480,200),(474,190),(464,196)]
gm=poly(glass)>.02; base=head.copy()
for x in range(469,481):  # behind the hinge: his cheek between the hair above it and the ear below it
    for y in range(155,190): t=(y-154)/36; base[y,x,:3]=head[154,x,:3]*(1-t)+head[190,x,:3]*t
hole=gm&(head[...,3]>250)&(xx>480)&~((xx>677)&(yy<184))
skin=membrane(base,hole)
# the edge of his cheek runs on where the glasses covered it
over(skin,stroke(curve([(466.5,152),(467,166),(468,178),(469.5,192)]),5.5),INK); skin[...,3]=np.maximum(skin[...,3]*(head[...,3]>0),0)
soft=cv2.GaussianBlur(nd.binary_erosion(gm,iterations=3).astype(np.float32),(0,0),2.2); hinge=poly([(469.5,162),(476,160),(490,157),(490,216),(481,202),(477,190),(474,181),(471,180.5),(467.5,183),(467,173)]); soft=np.where(xx<488,hinge,soft)
face=head.copy(); face[...,3]=np.minimum(head[...,3],soft*255)
# brows
bl=poly([(478,158),(484,140),(498,130),(540,130),(556,142),(554,151),(520,151),(498,153)]); br=poly([(586,136),(604,126),(652,126),(674,148),(660,147),(630,146),(598,149)])
clean=membrane(face,(np.maximum(bl,br)>.02)); L=face[...,:3].mean(2); Ls=clean[...,:3].mean(2); dk=np.nan_to_num(np.clip((Ls-L)/np.maximum(Ls-18,1)*1.12-.06,0,1))
brow=[]; 
for m in (bl,br): b=np.zeros((H,W,4),np.float32); b[...,:3]=(24,22,30); b[...,3]=dk*m*255; brow.append(b)
a=face[...,3].copy(); face[...,:3]=clean[...,:3]; face[...,3]=a
# whites of the eyes, without the iris (the iris is drawn, so it can look about)
eyes=[[(503.5,180),(509,176.5),(514,173.8),(524,172.8),(534,174.2),(541,177.5),(546,179.8),(540,181.5),(532,184),(521,185.6),(511,184)],[(610,176),(615,172.5),(621,169.8),(631,168.6),(641,170),(646,172.8),(650.5,175.3),(645,178.2),(637,180.8),(628,181.5),(619,180),(612,177.5)]]
lash=[[(512,174.4),(514,171),(524,169.8),(534,171.3),(536.5,175),(530,174),(518,174)],[(618.5,171),(621,167.3),(631,166),(641,167.5),(643.5,171.4),(637,170.2),(625,170.2)]]
for e,l in zip(eyes,lash):
    over(face,poly(l)*(face[...,3]/255),(12,9,12)); q=curve(e,closed=True); m=poly(q)*(face[...,3]/255); over(face,m,hexc('#e9ecf4')); over(face,m*np.clip((q[:,1].mean()-.5-yy)/5,0,1)*.4,hexc('#5b5a70'))
# a smile: the corners of the mouth go up and out, the lips follow
def warp(img,dx,dy): return np.dstack([cv2.remap(img[...,k],xx-dx,yy-dy,cv2.INTER_CUBIC) for k in range(4)])
G=lambda cx,cy,sx,sy:np.exp(-((xx-cx)**2/(2*sx*sx)+(yy-cy)**2/(2*sy*sy)))
dx=-13*G(532,272,15,13)+13*G(622,270,15,13); dy=-19*G(527,275,17,17)-19*G(627,272,17,17)+6*G(577,284,28,10)-3*G(577,262,20,8)
mm=cv2.GaussianBlur(poly([(496,236),(536,228),(618,228),(658,236),(660,292),(612,306),(544,306),(496,292)]),(0,0),4)
src=skin.copy(); a=face[...,3:]/255; src[...,:3]=face[...,:3]*a+skin[...,:3]*(1-a)
smile=warp(src,dx,dy); smile[...,3]=mm*255
for pts in ([(517,246),(508,254),(506,264),(510,273)],[(638,243),(648,251),(650,261),(646,270)]): over(smile,cv2.GaussianBlur(stroke(curve(pts),3.6,taper=True),(0,0),1)*.34,hexc('#7a2f12'))  # the creases a smile leaves in his cheeks
down=warp(src,1.5*G(532,272,15,13)-1.5*G(622,270,15,13),5*G(530,274,15,13)+5*G(624,271,15,13)); down[...,3]=mm*255
P=dict(head=skin,face=face,browL=brow[0],browR=brow[1],smile=smile,worry=down,free=free,upper=upper,fore=fore)
# saved small, each cut to its own edges
def save(k,scale,out,q=86):
    v=np.nan_to_num(P[k]); al=v[...,3]>2; ys,xs=np.where(al); pad=4; x0,x1,y0,y1=max(0,xs.min()-pad),min(W,xs.max()+pad+1),max(0,ys.min()-pad),min(H,ys.max()+pad+1); c=v[y0:y1,x0:x1]
    w,h=round((x1-x0)*scale),round((y1-y0)*scale); pm=c.copy(); pm[...,:3]*=pm[...,3:]/255; r=cv2.resize(pm,(w,h),interpolation=cv2.INTER_AREA); r[...,:3]=np.where(r[...,3:]>0,r[...,:3]*255/np.maximum(r[...,3:],1e-3),0)
    from PIL import Image
    im=Image.fromarray(np.clip(r[...,[2,1,0,3]],0,255).round().astype(np.uint8),'RGBA'); im.save(f'{out}/{k}.webp',quality=q,method=6,alpha_quality=85); return dict(x=int(x0),y=int(y0),w=int(x1-x0),h=int(y1-y0),bytes=os.path.getsize(f'{out}/{k}.webp'))
FINE=('head','face','browL','browR','smile','worry')
out=HERE+'/small'; os.makedirs(out,exist_ok=True); place={k:save(k,.5 if k in FINE else .42,out,84 if k in FINE else 80) for k in P}
print({k:v.pop('bytes') for k,v in place.items()}); json.dump(place,open(HERE+'/place.json','w'),indent=1)
