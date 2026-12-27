// v3.5 Simcut: the picture. One small drawing engine on the phone's graphics chip (WebGL 2) lays the clips, words and stickers over each
// other, colours them, moves from one clip to the next and adds effects. The preview and the finished file are drawn by the same
// code, so what you see is what you get. No AI and nothing sent anywhere.

/* ---------- looks: ready colour settings. Every number is a share, 0 = as filmed ---------- */
export const ADJ = [["ex", "Light", -1, 1], ["co", "Contrast", -1, 1], ["sa", "Colour", -1, 1], ["te", "Warmth", -1, 1], ["ti", "Tint", -1, 1], ["hi", "Bright parts", -1, 1], ["sh", "Dark parts", -1, 1], ["sp", "Sharpness", 0, 1], ["fa", "Fade", 0, 1], ["vi", "Dark edges", 0, 1], ["gr", "Grain", 0, 1], ["hu", "Shift colours", -1, 1]];
export const LOOKS = {
  clear: ["Clear", { ex: 0.08, co: 0.12, sa: 0.1, sh: 0.15, sp: 0.25 }], vivid: ["Vivid", { co: 0.18, sa: 0.42, sp: 0.2 }], warm: ["Warm", { te: 0.4, sa: 0.08, ex: 0.05 }], cool: ["Cool", { te: -0.38, co: 0.08 }],
  gold: ["Golden hour", { te: 0.5, ex: 0.08, hi: 0.15, sa: 0.12, S: [0.02, -0.01, -0.03], H: [0.06, 0.03, -0.04] }], savanna: ["Savanna", { te: 0.32, sa: 0.2, co: 0.14, ti: -0.12, H: [0.05, 0.03, -0.03] }], harmattan: ["Harmattan", { te: 0.28, sa: -0.25, fa: 0.4, co: -0.1, H: [0.05, 0.03, 0] }],
  skin: ["Soft skin", { ex: 0.12, co: -0.1, te: 0.08, hi: -0.12, sh: 0.22, sa: 0.04 }], portrait: ["Portrait", { ex: 0.06, sh: 0.18, te: 0.12, vi: 0.3, sp: 0.15 }], food: ["Food", { sa: 0.3, te: 0.18, ex: 0.1, sp: 0.35, co: 0.1 }], cinema: ["Cinema", { co: 0.2, sa: -0.06, S: [-0.05, 0.02, 0.06], H: [0.07, 0.02, -0.05], vi: 0.25 }],
  film: ["Film", { co: 0.12, fa: 0.3, gr: 0.35, te: 0.1, S: [0.01, 0.01, 0.04] }], faded: ["Faded", { fa: 0.7, co: -0.12, sa: -0.2 }], old: ["Old photo", { sa: -0.55, te: 0.45, fa: 0.5, gr: 0.4, vi: 0.45 }], sepia: ["Sepia", { sa: -1, H: [0.12, 0.05, -0.1], S: [0.06, 0.01, -0.05], fa: 0.2 }],
  mono: ["Black and white", { sa: -1, co: 0.15 }], noir: ["Strong black and white", { sa: -1, co: 0.5, vi: 0.5, gr: 0.2 }], silver: ["Silver", { sa: -0.75, co: 0.25, te: -0.12 }], night: ["Night", { ex: -0.3, te: -0.45, sa: -0.15, vi: 0.4, S: [-0.02, 0, 0.05] }], emerald: ["Emerald", { ti: -0.4, S: [-0.03, 0.03, 0.01], co: 0.1 }], rose: ["Rose", { ti: 0.35, ex: 0.08, H: [0.05, 0, 0.03] }],
  news: ["News", { ex: 0.05, co: 0.16, sa: -0.05, sp: 0.4 }], dream: ["Dream", { co: -0.22, ex: 0.15, sa: 0.1, fa: 0.35, H: [0.03, 0, 0.05] }], bold: ["Bold", { co: 0.4, sa: 0.25, sp: 0.3, vi: 0.2 }],
};
export const TRANS = { fade: "Fade", black: "Through black", white: "Through white", left: "Slide left", right: "Slide right", up: "Slide up", down: "Slide down", push: "Push", wipe: "Wipe", circle: "Circle", box: "Box", clock: "Clock", zoom: "Zoom in", out: "Zoom out", spin: "Turn", blur: "Blur", whip: "Whip", glitch: "Broken signal", flash: "Flash", blinds: "Blinds", tiles: "Tiles", dust: "Dust", door: "Doors", page: "Fold" };
export const FX = { hide: "Hide a part", look: "Colour the whole picture", shake: "Shake", beat: "Beat zoom", glitch: "Broken signal", split: "Colour split", vhs: "Old tape", oldfilm: "Old film", grain: "Grain", leak: "Light leak", flash: "Flashes", blur: "Soft blur", glow: "Glow", pixel: "Pixels", mirror: "Mirror", kaleido: "Kaleidoscope", spot: "Spotlight", bars: "Cinema bars", snow: "Falling dust", rain: "Rain", heat: "Heat", nightcam: "Night camera", zoomin: "Slow zoom in", zoomout: "Slow zoom out", tilt: "Small world", gold: "Gold dust", confetti: "Confetti", rays: "Turning rays" };
export const BLENDS = { normal: "Normal", multiply: "Darken together", screen: "Lighten together", overlay: "Contrast", add: "Add light", darken: "Keep darker", lighten: "Keep lighter", soft: "Soft light" };
export const SHAPES = { none: "None", circle: "Circle", box: "Box", line: "Half", band: "Band", heart: "Heart", star: "Star" };
const TID = Object.keys(TRANS), FID = Object.keys(FX), BID = Object.keys(BLENDS), SID = Object.keys(SHAPES);

/** The colour settings of a clip: its look at the chosen strength, with its own changes on top. */
export function gradeOf(c) { const o = {}, L = LOOKS[c.look?.n]?.[1], k = c.look?.k ?? 1; if (L) for (const x in L) o[x] = Array.isArray(L[x]) ? L[x].map((v) => v * k) : L[x] * k; if (c.adj) for (const x in c.adj) if (typeof c.adj[x] === "number") o[x] = (o[x] || 0) + c.adj[x]; return o; }

const HEAD = `#version 300 es
precision highp float; precision highp int; in vec2 v; out vec4 o;
float rnd(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noi(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y); }
const vec3 LU=vec3(.2126,.7152,.0722);
`;
const GRADE = `uniform float uG[12]; uniform vec3 uS,uH;
vec3 grade(vec3 c,vec2 p,float t){ c*=exp2(uG[0]*1.4); c*=vec3(1.+uG[3]*.24,1.+uG[3]*.03,1.-uG[3]*.26); c*=vec3(1.+uG[4]*.08,1.-uG[4]*.14,1.+uG[4]*.08); float l=dot(c,LU);
 float hw=smoothstep(.4,1.,l),sw=1.-smoothstep(0.,.55,l); c+=uG[5]*.32*hw*(uG[5]>0.?max(1.1-c,0.):c); c+=uG[6]*.34*sw*(uG[6]>0.?(.55-c*.6):c); c=clamp(c,0.,1.2);
 if(uG[1]>0.){ vec3 s=clamp(c,0.,1.); s=s*s*(3.-2.*s); c=mix(c,s,uG[1]); c=(c-.5)*(1.+uG[1]*.35)+.5; } else c=(c-.5)*(1.+uG[1]*.7)+.5;
 l=dot(c,LU); float m=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b)); c=mix(vec3(l),c,uG[2]>0.?1.+uG[2]*(1.6-(m-n)):1.+uG[2]);
 if(uG[11]!=0.){ float a=uG[11]*3.14159; vec3 k=vec3(.57735); c=c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a)); }
 c+=uS*(1.-smoothstep(0.,.7,l))*1.4+uH*smoothstep(.3,1.,l)*1.4; c=mix(c,c*.78+.13,uG[8]); vec2 q=p-.5; c*=1.-uG[9]*smoothstep(.12,.62,dot(q,q)*1.35); c+=(rnd(floor(p*vec2(900.,900.))+fract(t)*97.)-.5)*uG[10]*.22; return clamp(c,0.,1.); }
`;
const VERT = `#version 300 es
in vec2 a; uniform vec2 uPos,uSize,uRes; uniform float uRot,uPad; out vec2 v; void main(){ v=a; vec2 q=(a-.5)*(uSize+2.*uPad); float c=cos(uRot),s=sin(uRot); vec2 p=uPos+vec2(q.x*c-q.y*s,q.x*s+q.y*c); gl_Position=vec4(p.x/uRes.x*2.-1.,p.y/uRes.y*2.-1.,0,1); }`;
const FULL = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a; gl_Position=vec4(a*2.-1.,0,1); }`;
const LAYER = HEAD + GRADE + `uniform sampler2D uTex,uMat,uDst; uniform vec2 uSize,uPx,uRes; uniform float uPad,uOp,uRad,uT,uFlat; uniform vec4 uCrop; uniform bvec2 uFlip; uniform int uHasMat,uBlend,uShape; uniform vec4 uKey,uSh; uniform vec4 uSh2; uniform vec4 uBor,uDrop; uniform float uBorW;
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float shape(vec2 p){ float d; vec2 q=(p-uSh.xy)*vec2(uSize.x/uSize.y,1.); float c=cos(uSh2.x),s=sin(uSh2.x); q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c); vec2 z=uSh.zw;
 if(uShape==1) d=(length(q/z)-1.)*min(z.x,z.y); else if(uShape==2) d=rbox(q,z,min(z.x,z.y)*.12); else if(uShape==3) d=q.y; else if(uShape==4) d=abs(q.y)-z.y;
 else if(uShape==5){ q=q/z.x*vec2(1.,-1.); q.y+=.25; q.x=abs(q.x); q*=.85; q.y+=.32; d=(q.y+q.x>1.?length(q-vec2(.25,.75))-.35355:sqrt(min(dot(q-vec2(0.,1.),q-vec2(0.,1.)),dot(q-.5*max(q.x+q.y,0.),q-.5*max(q.x+q.y,0.))))*sign(q.x-q.y))*z.x; }
 else { q/=z.x; float an=atan(q.x,-q.y),r=length(q),k=.6283185; an=mod(an+k,2.*k)-k; vec2 e=r*vec2(cos(an),abs(sin(an))); vec2 A=vec2(1.,0.),B=.45*vec2(cos(k),sin(k)); vec2 n=normalize(vec2(-(B-A).y,(B-A).x)); d=-dot(e-A,n)*z.x; }
 float w=max(uSh2.y,.0025); float m=1.-smoothstep(-w,w,d); return uSh2.z>.5?1.-m:m; }
vec3 bl(vec3 b,vec3 s){ if(uBlend==1) return b*s; if(uBlend==2) return b+s-b*s; if(uBlend==3) return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b)); if(uBlend==4) return min(b+s,1.); if(uBlend==5) return min(b,s); if(uBlend==6) return max(b,s); return mix(2.*b*s+b*b*(1.-2.*s),sqrt(b)*(2.*s-1.)+2.*b*(1.-s),step(.5,s)); }
void main(){ vec2 full=uSize+2.*uPad,p=(v*full-uPad)/uSize,px=(p-.5)*uSize; float d=rbox(px,uSize*.5,uRad*min(uSize.x,uSize.y)*.5); float in_=clamp(.5-d,0.,1.); vec2 q=clamp(p,0.,1.); if(uFlip.x) q.x=1.-q.x; if(uFlip.y) q.y=1.-q.y; vec2 uv=uCrop.xy+q*uCrop.zw; vec4 c=texture(uTex,uv); float a=c.a;
 if(uFlat<.5){ vec3 k=a>.003?c.rgb/a:vec3(0.); if(uG[7]>0.){ vec3 n=(texture(uTex,uv+vec2(uPx.x,0.)).rgb+texture(uTex,uv-vec2(uPx.x,0.)).rgb+texture(uTex,uv+vec2(0.,uPx.y)).rgb+texture(uTex,uv-vec2(0.,uPx.y)).rgb)*.25; k=clamp(k+(k-n)*uG[7]*2.2,0.,1.); }
  if(uKey.a>0.){ vec3 kk=uKey.rgb; float ky=dot(kk,LU),cy=dot(k,LU); vec2 kc=vec2(kk.r-ky,kk.b-ky),cc=vec2(k.r-cy,k.b-cy); float dd=distance(kc,cc); float tol=.05+uKey.a*.42; a*=smoothstep(tol*.62,tol,dd); float sp=max(0.,dot(normalize(kc+1e-5),cc)-length(kc)*.25)*(1.-smoothstep(tol,tol*1.9,dd)); k-=vec3(normalize(kc+1e-5).x,-.5*(normalize(kc+1e-5).x+normalize(kc+1e-5).y),normalize(kc+1e-5).y)*sp; }
  k=grade(clamp(k,0.,1.),p,uT); if(uHasMat==1){ float m=texture(uMat,uv).r; a*=smoothstep(.32,.68,m); } c=vec4(k*a,a); }
 if(uShape>0) c*=shape(vec2(p.x,1.-p.y)); c*=in_; if(uBorW>0.){ float b=clamp(.5-d,0.,1.)*clamp(d+uBorW+.5,0.,1.); c=mix(c,vec4(uBor.rgb*uBor.a,uBor.a),b*uBor.a); }
 if(uDrop.a>0.){ float s=rbox(px-vec2(uDrop.x,-uDrop.y),uSize*.5,uRad*min(uSize.x,uSize.y)*.5); float sa=uDrop.a*(1.-smoothstep(-uDrop.z,uDrop.z,s)); c+=vec4(0.,0.,0.,sa)*(1.-c.a); }
 c*=uOp; if(uBlend>0&&c.a>.001){ vec3 b=texture(uDst,gl_FragCoord.xy/uRes).rgb,s=c.rgb/c.a; c.rgb=clamp(bl(b,s),0.,1.)*c.a; } o=c; }`;
const COPY = HEAD + `uniform sampler2D uTex; uniform vec4 uCrop; uniform float uDim; void main(){ vec4 c=texture(uTex,uCrop.xy+v*uCrop.zw); o=vec4(c.rgb*uDim,1.); }`;
const SPREAD = HEAD + `uniform sampler2D uTex; uniform vec2 uDir; void main(){ vec4 c=texture(uTex,v)*.2270270; c+=(texture(uTex,v+uDir*1.3846154)+texture(uTex,v-uDir*1.3846154))*.3162162; c+=(texture(uTex,v+uDir*3.2307692)+texture(uTex,v-uDir*3.2307692))*.0702703; o=c; }`;
const FLAT = HEAD + `uniform vec4 uA,uB; uniform float uAng; uniform int uKind; void main(){ float k=uKind==2?length(v-.5)*1.35:dot(v-.5,vec2(sin(uAng),cos(uAng)))+.5; o=vec4(uKind==0?uA.rgb:mix(uB.rgb,uA.rgb,clamp(k,0.,1.)),1.); }`;
const MIX = HEAD + `uniform sampler2D uTex,uDst; uniform float k; uniform int m; uniform vec2 uRes; const float PI=3.14159265;
vec4 A(vec2 p){ return texture(uTex,clamp(p,0.,1.)); } vec4 B(vec2 p){ return texture(uDst,clamp(p,0.,1.)); }
vec2 mir(vec2 p){ return 1.-abs(1.-mod(p,2.)); }
void main(){ float e=k<.5?2.*k*k:1.-pow(-2.*k+2.,2.)/2.; vec2 p=v; vec4 c; float asp=uRes.x/uRes.y;
 if(m==0) c=mix(A(p),B(p),k); else if(m==1) c=k<.5?A(p)*(1.-2.*k):B(p)*(2.*k-1.); else if(m==2) c=k<.5?mix(A(p),vec4(1),2.*k):mix(vec4(1),B(p),2.*k-1.);
 else if(m==3) c=p.x<1.-e?A(p):B(vec2(p.x-(1.-e),p.y)); else if(m==4) c=p.x>e?A(p):B(vec2(p.x+1.-e,p.y)); else if(m==5) c=p.y>e?A(p):B(vec2(p.x,p.y+1.-e)); else if(m==6) c=p.y<1.-e?A(p):B(vec2(p.x,p.y-1.+e));
 else if(m==7){ float x=p.x+e; c=x<1.?A(vec2(x,p.y)):B(vec2(x-1.,p.y)); } else if(m==8){ float s=smoothstep(-.06,.06,p.x-(1.-e*1.12+.06)); c=mix(A(p),B(p),s); }
 else if(m==9){ float d=length((p-.5)*vec2(asp,1.)),r=e*length(vec2(asp,1.))*.52; c=mix(B(p),A(p),smoothstep(r-.012,r+.012,d)); } else if(m==10){ vec2 q=abs(p-.5); float r=e*.51; c=max(q.x,q.y)<r?B(p):A(p); }
 else if(m==11){ float a=atan(p.x-.5,p.y-.5)/(2.*PI); a=a<0.?a+1.:a; c=a<k?B(p):A(p); }
 else if(m==12){ vec2 a=.5+(p-.5)*(1.-e*.65),b=.5+(p-.5)*(1.6-.6*e); c=mix(A(a),B(b),smoothstep(.35,.75,k)); } else if(m==13){ vec2 a=.5+(p-.5)*(1.+e*.7),b=.5+(p-.5)*(.5+.5*e); c=mix(texture(uTex,mir(a)),B(b),smoothstep(.35,.75,k)); }
 else if(m==14){ float an=e*PI*.5,s=k<.5?an:an-PI*.5,z=1.+sin(k*PI)*.35; vec2 q=(p-.5)*vec2(asp,1.)*z; q=vec2(q.x*cos(s)-q.y*sin(s),q.x*sin(s)+q.y*cos(s))/vec2(asp,1.)+.5; c=k<.5?texture(uTex,mir(q)):texture(uDst,mir(q)); }
 else if(m==15){ float r=sin(k*PI)*.035; c=vec4(0); for(int i=0;i<12;i++){ float a=float(i)*2.399963,d=sqrt(float(i)/12.)*r; vec2 q=p+vec2(cos(a)/asp,sin(a))*d; c+=mix(A(q),B(q),smoothstep(.3,.7,k)); } c/=12.; }
 else if(m==16){ float x=p.x+e*2.,b=sin(k*PI)*.06; c=vec4(0); for(int i=0;i<9;i++){ float q=mir(vec2(x+(float(i)-4.)/8.*b,0.)).x; c+=k<.5?A(vec2(q,p.y)):B(vec2(mir(vec2(x-2.+(float(i)-4.)/8.*b,0.)).x,p.y)); } c/=9.; }
 else if(m==17){ float g=sin(k*PI),b=floor(p.y*18.),r=(rnd(vec2(b,floor(k*14.)))-.5)*g*.22; vec2 q=vec2(fract(p.x+r),p.y); float s=step(.5,k+(rnd(vec2(b,3.))-.5)*.5*g); c.r=mix(A(q+vec2(.012*g,0.)),B(q+vec2(.012*g,0.)),s).r; c.g=mix(A(q),B(q),s).g; c.b=mix(A(q-vec2(.012*g,0.)),B(q-vec2(.012*g,0.)),s).b; c.a=1.; }
 else if(m==18){ c=mix(A(p),B(p),step(.5,k))+vec4(vec3(pow(1.-abs(2.*k-1.),2.2)),0.); } else if(m==19){ float s=fract(p.x*9.); c=s<e?B(p):A(p); } else if(m==20){ vec2 g=floor(p*vec2(8.*asp,8.)); float r=rnd(g+7.); c=mix(A(p),B(p),smoothstep(r-.12,r+.12,k*1.24-.12)); }
 else if(m==21){ float n=noi(p*vec2(9.*asp,9.))*.6+noi(p*vec2(38.*asp,38.))*.4; c=mix(A(p),B(p),smoothstep(n-.09,n+.09,k*1.2-.1)); } else if(m==22){ float w=e*.5; c=p.x<.5-w?A(vec2(p.x+w,p.y)):p.x>.5+w?A(vec2(p.x-w,p.y)):B(p); }
 else { float f=1.-e; if(p.x>f){ c=B(p); c.rgb*=mix(.55,1.,clamp((p.x-f)*5.+k,0.,1.)); } else { c=A(vec2(p.x/max(f,.001),.5+(p.y-.5)*(1.-.12*e*(p.x/max(f,.001))))); c.rgb*=1.-.4*e*(p.x/max(f,.001)); } }
 o=vec4(c.rgb,1.); }`;
const EFFECT = HEAD + GRADE + `uniform sampler2D uTex,uDst; uniform float k,t,u,uBeat; uniform int m; uniform vec2 uRes; uniform vec4 uBox; uniform float uAng; uniform int uHide; vec3 T(vec2 p){ return texture(uTex,clamp(p,0.,1.)).rgb; }
void main(){ vec2 p=v; float asp=uRes.x/uRes.y; vec3 c=T(p);
 if(m==0){ vec2 q=(vec2(p.x,1.-p.y)-uBox.xy)*vec2(asp,1.); float ca=cos(uAng),sa=sin(uAng); q=vec2(q.x*ca+q.y*sa,-q.x*sa+q.y*ca); vec2 z=uBox.zw; float d=uHide==1?max(abs(q.x)-z.x,abs(q.y)-z.y):(length(q/z)-1.)*min(z.x,z.y); float a=1.-smoothstep(-.004,.004,d); if(a>0.){ vec3 h; float n=mix(26.,7.,k); if(uHide==2||uHide==1&&k>.985) h=vec3(.03); else { vec2 g=vec2(n/max(z.x,z.y)*.5*asp,n/max(z.x,z.y)*.5); vec2 f=(floor(p*g)+.5)/g; h=vec3(0.); for(int i=0;i<9;i++) h+=T(f+(vec2(float(i%3),float(i/3))-1.)/g*.33); h/=9.; if(uHide==0){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<40;i++){ float an=float(i)*2.399963,r=sqrt((float(i)+.5)/40.)*max(z.x,z.y)*(.25+.5*k); s+=T(p+vec2(cos(an)/asp,sin(an))*r); w+=1.; } h=s/w; } } c=mix(c,h,a); } }
 else if(m==1) c=mix(c,grade(c,p,t),k);
 else if(m==2){ vec2 j=vec2(noi(vec2(t*11.,1.))-.5,noi(vec2(2.,t*11.))-.5)*.05*k; c=T(.5+(p-.5)*(1.-.05*k)+j); } else if(m==3){ float z=1.-.13*k*uBeat; c=T(.5+(p-.5)*z); }
 else if(m==4){ float on=step(.55,noi(vec2(t*6.,4.))),b=floor(p.y*24.),r=(rnd(vec2(b,floor(t*16.)))-.5)*.14*k*on*step(.6,rnd(vec2(b,floor(t*9.)))); vec2 q=vec2(p.x+r,p.y); c=vec3(T(q+vec2(.01*k*on,0.)).r,T(q).g,T(q-vec2(.01*k*on,0.)).b); }
 else if(m==5){ vec2 d=(p-.5)*.035*k+vec2(.004*k,0.); c=vec3(T(p+d).r,c.g,T(p-d).b); }
 else if(m==6){ float y=p.y+(rnd(vec2(floor(p.y*240.),floor(t*24.)))-.5)*.0016*k,w=sin(p.y*7.+t*2.)*.002*k+step(.985,fract(p.y*.6-t*.11))*.02*k; c=vec3(T(vec2(p.x+w+.005*k,y)).r,T(vec2(p.x+w,y)).g,T(vec2(p.x+w-.005*k,y)).b); c*=1.-.14*k*step(.5,fract(p.y*uRes.y*.25)); c+=(rnd(p*uRes+fract(t)*91.)-.5)*.14*k; c=mix(vec3(dot(c,LU)),c,1.-.2*k); }
 else if(m==7){ float j=(noi(vec2(floor(t*18.),9.))-.5)*.006*k; c=T(p+vec2(0.,j)); float l=dot(c,LU); c=mix(c,vec3(l)*vec3(1.08,.98,.8),.85*k); c*=1.-.18*k*rnd(vec2(floor(t*18.),1.)); c+=(rnd(floor(p*uRes*.6)+fract(t)*77.)-.5)*.2*k; float s=rnd(vec2(floor(t*9.),5.)); c+=.25*k*smoothstep(.0014,0.,abs(p.x-s))*step(.5,rnd(vec2(floor(t*9.),8.))); vec2 q=p-.5; c*=1.-1.3*k*dot(q,q); }
 else if(m==8) c+=(rnd(floor(p*uRes*.7)+fract(t)*83.)-.5)*.3*k; else if(m==9){ float a=noi(vec2(t*.35,2.)),b=noi(vec2(5.,t*.28)); vec2 q=vec2(a*1.4-.2,b*1.2-.1); float d=length((p-q)*vec2(asp,1.)); c=1.-(1.-c)*(1.-vec3(1.,.45,.15)*k*.85*smoothstep(.75,0.,d)); d=length((p-vec2(1.-q.y,q.x))*vec2(asp,1.)); c=1.-(1.-c)*(1.-vec3(.95,.2,.35)*k*.5*smoothstep(.6,0.,d)); }
 else if(m==10) c=mix(c,vec3(1.),k*.8*pow(uBeat,2.)); else if(m==11||m==12){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<36;i++){ float an=float(i)*2.399963,r=sqrt((float(i)+.5)/36.)*(m==11?.03:.05)*(m==11?k:1.); vec3 x=T(p+vec2(cos(an)/asp,sin(an))*r); if(m==12) x*=smoothstep(.45,1.,dot(x,LU)); s+=x; w+=1.; } s/=w; c=m==11?s:1.-(1.-c)*(1.-s*1.3*k); }
 else if(m==13){ float n=mix(160.,26.,k); vec2 g=vec2(n*asp,n); c=T((floor(p*g)+.5)/g); } else if(m==14) c=T(vec2(k>.5?abs(p.x-.5)+.5:.5-abs(p.x-.5),p.y));
 else if(m==15){ vec2 q=(p-.5)*vec2(asp,1.); float a=atan(q.y,q.x)+t*.25,r=length(q),n=6.28318/6.; a=abs(mod(a,n)-n*.5); c=mix(c,T(abs(fract(vec2(cos(a),sin(a))*r/vec2(asp,1.)+.5)*1.)),k); }
 else if(m==16){ vec2 q=(vec2(p.x,1.-p.y)-uBox.xy)*vec2(asp,1.); float d=length(q)/max(uBox.z*1.6,.05); c*=mix(1.,.16,k*smoothstep(.7,1.25,d)); } else if(m==17){ float b=.14*k*smoothstep(0.,.08,min(u,1.)); if(p.y<b||p.y>1.-b) c=vec3(0.); }
 else if(m==18){ float s=0.; for(int i=1;i<5;i++){ float f=float(i); vec2 g=vec2(p.x*asp*(9.+5.*f)+sin(t*.5+f)*.6,(1.-p.y)*(9.+5.*f)-t*(1.1+.3*f)); vec2 id=floor(g),q=fract(g)-.5; float r=rnd(id+f*17.); if(r>.86) s+=smoothstep(.16,.0,length(q-(vec2(rnd(id),rnd(id+3.))-.5)*.6))*(.35+.65*rnd(id+9.)); } c=1.-(1.-c)*(1.-vec3(1.,.97,.9)*s*.8*k); }
 else if(m==19){ float s=0.; for(int i=1;i<4;i++){ float f=float(i); vec2 g=vec2((p.x*asp+p.y*.12)*(34.+16.*f),p.y*(3.+f)+t*(6.+2.*f)); vec2 id=floor(g),q=fract(g); s+=step(.9,rnd(id+f*31.))*smoothstep(.12,0.,abs(q.x-.5))*smoothstep(0.,.5,q.y)*smoothstep(1.,.5,q.y); } c=c*(1.-.16*k)+vec3(.75,.82,.9)*s*.34*k; }
 else if(m==20) c=T(p+vec2(sin(p.y*42.+t*6.),cos(p.x*36.+t*5.))*.0045*k*(.5+noi(p*5.+t)));
 else if(m==21){ float l=dot(c,LU); l=pow(l,.62)*1.15; vec3 g=vec3(.12,1.,.28)*l; g+=(rnd(p*uRes+fract(t)*61.)-.5)*.2; g*=1.-.12*step(.5,fract(p.y*uRes.y*.25)); vec2 q=p-.5; g*=1.-1.5*dot(q,q); c=mix(c,g,k); }
 else if(m==22||m==23){ float z=m==22?u:1.-u; c=T(.5+(p-.5)*(1.-.3*k*z)); } else if(m==24){ float f=smoothstep(.1,.42,abs(p.y-.5)); vec3 s=vec3(0.); for(int i=0;i<24;i++){ float an=float(i)*2.399963,r=sqrt((float(i)+.5)/24.)*.022*k*f; s+=T(p+vec2(cos(an)/asp,sin(an))*r); } s/=24.; float l=dot(s,LU); c=mix(vec3(l),s,1.+.35*k); }
 else if(m==25){ vec3 s=vec3(0.); for(int i=1;i<5;i++){ float f=float(i); vec2 g=vec2(p.x*asp*(4.+3.*f)+sin(t*.3+f)*.4,p.y*(4.+3.*f)-t*(.16+.1*f)); vec2 id=floor(g),q=fract(g)-.5; float r=rnd(id+f*23.); if(r>.8){ float w=pow(.5+.5*sin(t*(1.5+3.*rnd(id+5.))+r*40.),3.); s+=mix(vec3(1.,.72,.25),vec3(1.,.93,.7),rnd(id+2.))*smoothstep(.13,0.,length(q-(vec2(rnd(id+1.),rnd(id+3.))-.5)*.6))*(.15+w); } } c=1.-(1.-c)*(1.-min(vec3(1.),s)*k*1.2); }
 else if(m==26){ for(int i=1;i<5;i++){ float f=float(i); vec2 g=vec2(p.x*asp*(3.+2.4*f)+sin(t*1.1+f*2.)*.35,p.y*(3.+2.4*f)+t*(1.1+.4*f)); vec2 id=floor(g),q=fract(g)-.5-(vec2(rnd(id+1.),rnd(id+3.))-.5)*.5; float r=rnd(id+f*29.); if(r>.78){ float a=t*(2.+4.*rnd(id+4.))+r*30.; q=vec2(q.x*cos(a)-q.y*sin(a),q.x*sin(a)+q.y*cos(a)); float d=max(abs(q.x)*(1.+2.5*abs(sin(a*.8))),abs(q.y)*2.); float h=rnd(id+8.)*6.; vec3 z=clamp(abs(mod(h+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.)*.85+.15; c=mix(c,z,smoothstep(.17,.14,d)*min(1.,k*1.5)); } } }
 else if(m==27){ vec2 q=(p-.5)*vec2(asp,1.); float a=atan(q.y,q.x)+t*.35,s=smoothstep(-.12,.12,sin(a*12.)); c=1.-(1.-c)*(1.-vec3(1.,.93,.7)*s*.42*k*smoothstep(.02,.5,length(q))); }
 o=vec4(clamp(c,0.,1.),1.); }`;

const rgb = (h) => { const m = /^#?([0-9a-f]{6})/i.exec(h || ""); const n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export { rgb };

/** Where a picture of w × h stands on a canvas of W × H: size in points before turning, and its middle. */
export function standOf(c, place, w, h, W, H) {
  const cr = c.crop || [0, 0, 1, 1], cw = Math.max(1, w * cr[2]), ch = Math.max(1, h * cr[3]), k = (c.fit === "fill" ? Math.max(W / cw, H / ch) : c.fit === "stretch" ? 0 : Math.min(W / cw, H / ch)) * place.s;
  return { w: k ? cw * k : W * place.s, h: k ? ch * k : H * place.s, x: W * (0.5 + place.x), y: H * (0.5 + place.y), r: (place.r * Math.PI) / 180 };
}

export class Stage {
  constructor(canvas = document.createElement("canvas")) {
    this.canvas = canvas; const gl = (this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance", premultipliedAlpha: false }));
    if (!gl) throw new Error("This phone's browser can't draw video. Update Chrome or the app, then try again.");
    this.progs = {}; this.tex = new Map(); this.w = this.h = 0; canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; }); canvas.addEventListener("webglcontextrestored", () => { this.lost = false; this.setup(); const { w, h } = this; this.w = this.h = 0; this.size(w, h); this.onback?.(); }); this.setup();
  }
  setup() { const gl = this.gl; this.progs = {}; this.tex = new Map(); this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); this.none = this.texture(1, 1); }
  prog(name) {
    let P = this.progs[name]; if (P) return P; const gl = this.gl, [vs, fs] = { layer: [VERT, LAYER], copy: [FULL, COPY], spread: [FULL, SPREAD], flat: [FULL, FLAT], mix: [FULL, MIX], fx: [FULL, EFFECT] }[name], p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("Simcut drawing: " + name + " " + gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); P = { p, u: {} }; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); P.u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name); } return (this.progs[name] = P);
  }
  texture(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.soft(); return t; }
  soft() { const gl = this.gl; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  board(w, h) { const gl = this.gl, t = this.texture(w, h), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  size(w, h) {
    if (w === this.w && h === this.h) return; const gl = this.gl; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; for (const b of this.boards || []) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); }
    const k = 128 / Math.max(w, h), sw = Math.max(8, Math.round(w * k)), sh = Math.max(8, Math.round(h * k)); this.boards = [this.board(w, h), this.board(w, h), this.board(w, h), this.board(sw, sh), this.board(sw, sh)]; [this.A, this.B, this.C, this.s1, this.s2] = this.boards;
  }
  /** Puts a picture on the graphics chip. `key` names a place that is used again; the same `stamp` means the picture did not change. */
  load(key, src, stamp = null) { const gl = this.gl; let e = this.tex.get(key); if (!e) { e = { t: gl.createTexture() }; gl.bindTexture(gl.TEXTURE_2D, e.t); this.soft(); this.tex.set(key, e); } else { if (stamp != null && e.stamp === stamp) { e.used = performance.now(); return e.t; } gl.bindTexture(gl.TEXTURE_2D, e.t); } if (src instanceof ImageBitmap) { const b = src; src = this.turn ||= document.createElement("canvas"); src.width = b.width; src.height = b.height; src.getContext("2d").drawImage(b, 0, 0); } /* the chip takes an ImageBitmap upside down */ gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); e.stamp = stamp; e.used = performance.now(); if (this.tex.size > 48) this.tidy(); return e.t; }
  tidy() { const L = [...this.tex].sort((a, b) => a[1].used - b[1].used).slice(0, this.tex.size - 32); for (const [k, e] of L) { this.gl.deleteTexture(e.t); this.tex.delete(k); } }
  run(name, to, set) { const gl = this.gl, P = this.prog(name); gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f || null); gl.viewport(0, 0, to?.w || this.w, to?.h || this.h); let n = 0; const u = P.u; set({ f: (k, v) => u[k] && gl.uniform1f(u[k], v), i: (k, v) => u[k] && gl.uniform1i(u[k], v), v2: (k, a, b) => u[k] && gl.uniform2f(u[k], a, b), v3: (k, a) => u[k] && gl.uniform3fv(u[k], a), v4: (k, a) => u[k] && gl.uniform4fv(u[k], a), fv: (k, a) => u[k] && gl.uniform1fv(u[k], a), b2: (k, a, b) => u[k] && gl.uniform2i(u[k], a ? 1 : 0, b ? 1 : 0), t: (k, t) => { if (!u[k]) return; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[k], n++); } }); gl.activeTexture(gl.TEXTURE0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  graded(S, g = {}) { S.fv("uG", new Float32Array([g.ex || 0, g.co || 0, g.sa || 0, g.te || 0, g.ti || 0, g.hi || 0, g.sh || 0, g.sp || 0, g.fa || 0, g.vi || 0, g.gr || 0, g.hu || 0])); S.v3("uS", g.S || [0, 0, 0]); S.v3("uH", g.H || [0, 0, 0]); }

  /** One picture laid on a board. L = { tex, w, h, c, place, flat, mat, matKey } where c holds the clip's settings. */
  layer(to, L, t) {
    const gl = this.gl, { c, place } = L, W = this.w, H = this.h, b = L.stand || standOf(c, place, L.w, L.h, W, H), cr = c.crop || [0, 0, 1, 1], low = Math.min(W, H); if (place.op <= 0.002 || b.w < 1 || b.h < 1) return; let mode = Math.max(0, BID.indexOf(c.blend || "normal"));
    if (mode) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.bindTexture(gl.TEXTURE_2D, this.C.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, W, H); }
    const drop = c.drop ? low * 0.03 : 0, pad = 2 + drop * 2.6, m = c.mask, sh = Math.max(0, SID.indexOf(m?.n || "none")); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.run("layer", to, (S) => {
      S.t("uTex", L.tex); S.t("uMat", L.mat || this.none); S.t("uDst", mode ? this.C.t : this.none); S.i("uHasMat", L.mat ? 1 : 0); S.v2("uRes", W, H); S.v2("uPos", b.x, H - b.y); S.v2("uSize", b.w, b.h); S.f("uRot", -b.r); S.f("uPad", pad); S.v2("uPx", 1 / L.w, 1 / L.h); S.v4("uCrop", [cr[0], 1 - cr[1] - cr[3], cr[2], cr[3]]); S.b2("uFlip", c.flipX, c.flipY); S.f("uOp", place.op); S.f("uRad", c.round || 0); S.f("uFlat", L.flat ? 1 : 0); S.f("uT", t % 10); S.i("uBlend", mode);
      const k = c.key; S.v4("uKey", k ? [...rgb(k.c), k.k ?? 0.35] : [0, 0, 0, 0]); S.i("uShape", sh); if (sh) { S.v4("uSh", [m.x ?? 0.5, m.y ?? 0.5, m.w ?? 0.3, m.h ?? m.w ?? 0.3]); S.v4("uSh2", [((m.r || 0) * Math.PI) / 180, (m.soft || 0) * 0.2, m.inv ? 1 : 0, 0]); }
      S.f("uBorW", (c.border?.w || 0) * low * 0.03); S.v4("uBor", c.border ? [...rgb(c.border.c || "#ffffff"), 1] : [0, 0, 0, 0]); S.v4("uDrop", c.drop ? [0, drop * 0.5, drop, 0.5 * c.drop] : [0, 0, 1, 0]); this.graded(S, L.flat ? {} : gradeOf(c));
    }); gl.disable(gl.BLEND);
  }
  /** What lies behind everything: a colour, two colours, a picture, or the clip itself made large and soft. */
  back(to, bg, under) {
    const W = this.w, H = this.h; if (bg.kind === "blur" && under?.tex) {
      const cr = under.c.crop || [0, 0, 1, 1], a = (under.w * cr[2]) / (under.h * cr[3]), z = W / H, k = a > z ? [z / a, 1] : [1, a / z], crop = [cr[0] + (cr[2] * (1 - k[0])) / 2, 1 - cr[1] - cr[3] + (cr[3] * (1 - k[1])) / 2, cr[2] * k[0], cr[3] * k[1]];
      this.run("copy", this.s1, (S) => { S.t("uTex", under.tex); S.v4("uCrop", crop); S.f("uDim", 0.72); }); for (let i = 0; i < 3; i++) { this.run("spread", this.s2, (S) => { S.t("uTex", this.s1.t); S.v2("uDir", (1 + i) / this.s1.w, 0); }); this.run("spread", this.s1, (S) => { S.t("uTex", this.s2.t); S.v2("uDir", 0, (1 + i) / this.s1.h); }); } return this.run("copy", to, (S) => { S.t("uTex", this.s1.t); S.v4("uCrop", [0, 0, 1, 1]); S.f("uDim", 1); });
    }
    if (bg.kind === "pic" && bg.tex) { const a = bg.w / bg.h, z = W / H, k = a > z ? [z / a, 1] : [1, a / z]; return this.run("copy", to, (S) => { S.t("uTex", bg.tex); S.v4("uCrop", [(1 - k[0]) / 2, (1 - k[1]) / 2, k[0], k[1]]); S.f("uDim", 1); }); }
    this.run("flat", to, (S) => { S.i("uKind", bg.kind === "two" ? 1 : bg.kind === "round" ? 2 : 0); S.v4("uA", [...rgb(bg.v || "#101418"), 1]); S.v4("uB", [...rgb(bg.v2 || bg.v || "#101418"), 1]); S.f("uAng", ((bg.a || 0) * Math.PI) / 180); });
  }
  /** Draws one moment. S = { t, bg, a, b, tr, k, top: [layers], fx: [{ c, rel, place, beat }], last: [layers] }. */
  draw(S) {
    if (this.lost) return; const { A, B } = this; let on = A, off = B;
    if (S.tr && S.b) { this.back(A, S.bg, S.a); if (S.a?.tex) this.layer(A, S.a, S.t); this.back(B, S.bg, S.b); if (S.b?.tex) this.layer(B, S.b, S.t); this.run("mix", this.C, (U) => { U.t("uTex", A.t); U.t("uDst", B.t); U.f("k", Math.min(1, Math.max(0, S.k))); U.i("m", Math.max(0, TID.indexOf(S.tr.n))); U.v2("uRes", this.w, this.h); }); this.run("copy", A, (U) => { U.t("uTex", this.C.t); U.v4("uCrop", [0, 0, 1, 1]); U.f("uDim", 1); }); }
    else { this.back(A, S.bg, S.a); if (S.a?.tex) this.layer(A, S.a, S.t); }
    for (const L of S.top || []) this.layer(on, L, S.t);
    for (const f of S.fx || []) { const m = FID.indexOf(f.c.fx); if (m < 0) continue; const k = f.c.k ?? 0.6; this.run("fx", off, (U) => { U.t("uTex", on.t); U.t("uDst", this.none); U.i("m", m); U.f("k", k * (f.place?.op ?? 1)); U.f("t", f.rel % 60); U.f("u", f.rel / f.c.dur); U.f("uBeat", f.beat || 0); U.v2("uRes", this.w, this.h); const p = f.place || { x: 0, y: 0, s: 1, r: 0 }; U.v4("uBox", [0.5 + p.x, 0.5 + p.y, (f.c.w ?? 0.16) * p.s, (f.c.h ?? f.c.w ?? 0.16) * p.s]); U.f("uAng", (p.r * Math.PI) / 180); U.i("uHide", { blur: 0, pixel: 3, box: 1, black: 2 }[f.c.how] ?? 0); this.graded(U, gradeOf(f.c)); }); [on, off] = [off, on]; }
    for (const L of S.last || []) this.layer(on, L, S.t);
    this.run("copy", null, (U) => { U.t("uTex", on.t); U.v4("uCrop", [0, 0, 1, 1]); U.f("uDim", 1); });
  }
  free() { const gl = this.gl; for (const b of this.boards || []) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); } for (const e of this.tex.values()) gl.deleteTexture(e.t); this.tex.clear(); gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
