# 主角「快遞」的 3D 模型和大頭照。整顆頭都用算式捏出來，用 Blender 的 Python 套件算圖。
#
#   pip install bpy==5.2.6 numpy scikit-image        （要 Python 3.13）
#   python model.py 2048 48 /完整路徑/大頭照.png 1       （4 核心約 5 分鐘；先看樣子用 600 16 … .55，幾秒就好）
#
# 參數：邊長（像素）、取樣數、存到哪裡（要寫完整路徑）、細緻度、鏡頭拉多遠（預設 .87，愈大人愈小）。
# 預設是露出眼睛的大頭照；前面加 GOG=on 是戴上雪鏡，加 WAVE=1 是舉手打招呼。算完用 fix.py 修嘴巴裡的細裂線。
# 設定和顏色寫在同一個資料夾的 README.md，改了樣子要一起改。
import bpy, numpy as np, sys, math, os
GOG=os.environ.get('GOG','up'); WAVE=os.environ.get('WAVE')=='1'
from skimage.measure import marching_cubes
from mathutils import Vector, Matrix, Euler
RES=int(sys.argv[1]); SPP=int(sys.argv[2]); OUT=sys.argv[3]; Q=float(sys.argv[4]) if len(sys.argv)>4 else 1
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return np.array([(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c])
smin=lambda a,b,k:(lambda h: b*(1-h)+a*h-k*h*(1-h))(np.clip(.5+.5*(b-a)/k,0,1))
smax=lambda a,b,k:-smin(-a,-b,k)
step=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def ell(x,y,z,c,r):
    p=[(x-c[0])/r[0],(y-c[1])/r[1],(z-c[2])/r[2]]
    k0=np.sqrt(p[0]**2+p[1]**2+p[2]**2)
    k1=np.sqrt((p[0]/r[0])**2+(p[1]/r[1])**2+(p[2]/r[2])**2)+1e-6
    return k0*(k0-1)/k1
sph=lambda x,y,z,c,r:np.sqrt((x-c[0])**2+(y-c[1])**2+(z-c[2])**2)-r
# ---- materials
def mat(name,col=None,rough=.6,sss=0,coat=0,vcol=False,bump=None,sheen=0,emit=0,metal=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    b=n['Principled BSDF']; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if col is not None: b.inputs['Base Color'].default_value=(*lin(col),1)
    if vcol:
        a=n.new('ShaderNodeAttribute'); a.attribute_name='Col'; l.new(a.outputs['Color'],b.inputs['Base Color'])
    if sss:
        b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(1,.35,.2); b.inputs['Subsurface Scale'].default_value=.09
    b.inputs['Specular IOR Level'].default_value=.12 if name=='eye' else .5; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.08
    if sheen: b.inputs['Sheen Weight'].default_value=sheen; b.inputs['Sheen Roughness'].default_value=.4
    if emit: b.inputs['Emission Color'].default_value=(*lin(col),1); b.inputs['Emission Strength'].default_value=emit
    if bump:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=bump[0]; t.inputs['Detail'].default_value=3
        c=n.new('ShaderNodeTexCoord'); l.new(c.outputs['Object'],t.inputs['Vector'])
        u=n.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump[1]; u.inputs['Distance'].default_value=.02
        l.new(t.outputs['Fac'],u.inputs['Height']); l.new(u.outputs['Normal'],b.inputs['Normal'])
    return m
HEAD=bpy.data.objects.new('head',None); S.collection.objects.link(HEAD)
def obj(name,v,f,m,parent=HEAD,smooth=True,col=None):
    me=bpy.data.meshes.new(name); me.from_pydata(np.asarray(v).tolist(),[],np.asarray(f).tolist()); me.update()
    me.materials.append(m)
    if col is not None:
        a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype('f').ravel())
    me.polygons.foreach_set('use_smooth',[smooth]*len(me.polygons))
    o=bpy.data.objects.new(name,me); S.collection.objects.link(o)
    if parent: o.parent=parent
    return o
def sdf(name,f,lo,hi,h,m,color=None,parent=HEAD,smooth=True):
    h=h/Q; ax=[np.arange(a,b+h,h) for a,b in zip(lo,hi)]
    g=np.meshgrid(*ax,indexing='ij'); d=f(*g)
    v,fa,_,_=marching_cubes(d,0,spacing=(h,)*3); v=v+np.array(lo)
    return obj(name,v,fa[:,::-1],m,parent,smooth,color(*v.T) if color else None)

# ================= 臉
EX,EZ,ER=.375,.045,.30
def base(x,y,z):
    d=ell(x,y,z,(0,0,.08),(.99,.92,.98))
    d=smin(d,ell(x,y,z,(0,-.10,-.45),(.80,.74,.60)),.22)
    for s in(-1,1): d=smin(d,sph(x,y,z,(s*.50,-.50,-.33),.37),.16)
    d=smin(d,sph(x,y,z,(0,-.60,-.93),.24),.16)
    return d
def eye2(x,z,s):
    u=(x-s*EX)*s; w=z-EZ                       # u 正的是外側
    e=(np.sqrt((u/.235)**2+(w/.285)**2)-1)*.235
    lid=w-(.185+.16*u+(.05 if s>0 else 0))      # 上眼皮往內壓，認真的眼神；一邊高一點
    low=-(w+.215-.25*u*u)
    return smax(smax(e,lid,.05),low,.04)
MX,MT=.05,-.375
def mouth2(x,z):
    u=x-MX
    top=MT+.55*u*u+.10*u-.01
    e=(np.sqrt((u/.44)**2+((z-MT-.03)/.385)**2)-1)*.40
    return smax(e,z-top,.05)
def face(x,y,z):
    d=base(x,y,z)
    for s in(-1,1): d=smin(d,sph(x,y,z,(s*EX,-.655,EZ),ER+.045),.06)
    d=smin(d,ell(x,y,z,(0,-.985,-.20),(.135,.135,.110)),.09)
    d=smin(d,ell(x,y,z,(0,-.88,.02),(.07,.10,.20)),.10)
    for s in(-1,1):
        ear=ell(x,y,z,(s*1.02,.02,-.06),(.17,.13,.24)); ear=smax(ear,-ell(x,y,z,(s*1.10,-.10,-.06),(.09,.09,.15)),.05)
        d=smin(d,ear,.06)
        d=smax(d,-smax(eye2(x,z,s),y+.45,.01),.022)
    lip=np.abs(mouth2(x,z)-.03)-.0
    d=d-.022*np.exp(-(lip/.035)**2)*(y<0)
    return smax(d,-smax(mouth2(x,z),y+.30,.02),.03)
SK,BL,DK,MO=lin('#ffc49a'),lin('#ee6a50'),lin('#3a1a12'),lin('#7a1420')
def facecol(x,y,z):
    c=np.tile(SK,(len(x),1)); mix=lambda c,k,t:c*(1-t[:,None])+k*t[:,None]
    f=(y<0)
    for s in(-1,1): c=mix(c,BL,.62*np.exp(-(((x-s*.60)/.20)**2+((z+.27)/.15)**2))*f)
    c=mix(c,BL,.50*np.exp(-((x/.13)**2+((z+.22)/.11)**2))*(y<-.9))
    for s in(-1,1): c=mix(c,BL,.5*np.exp(-(((x-s*1.1)/.1)**2+((z+.06)/.15)**2)))
    for s in(-1,1):
        e=eye2(x,z,s); u=(x-s*EX)*s; w=z-EZ
        up=step(-.02,.06,w+.05*u)
        t=(1-step(.010+.030*up,.016+.030*up,e))*up*(y<-.4)
    c=mix(c,MO,(1-step(-.004,.010,mouth2(x,z)))*f*(y>-.95))
    return c
skin=mat('skin',rough=.48,sss=.35,vcol=True)
sdf('face',face,(-1.25,-1.2,-1.2),(1.25,1.0,1.1),.0125,skin,facecol)
# 牙齒：上排，中間一條縫
def teeth(x,y,z):
    b=base(x,y,z); u=x-MX; top=MT+.55*u*u+.10*u
    d=np.maximum(mouth2(x,z)-.03, top-.140-z)
    d=smax(d,b+.045,.03); d=smax(d,-(b+.20),.03)
    gap=np.abs(u+.03)-(.020+.10*np.clip(top-.09-z,0,1))
    return d
sdf('teeth',teeth,(-.6,-1.1,-.75),(.7,-.3,-.05),.009,mat('teeth','#fffaf0',.25,coat=.5))
sdf('tongue',lambda x,y,z:smax(smax(ell(x,y,z,(MX+.02,-.60,-.745),(.25,.20,.12)),-ell(x,y,z,(MX+.02,-.72,-.60),(.025,.3,.05)),.06),np.maximum(base(x,y,z)+.09,mouth2(x,z)-.06),.03),(-.5,-1,-1.1),(.6,-.2,-.5),.012,mat('tongue','#f0626a',.35,sss=.3))
# 眼睛
def eyeball(s):
    n=260; th=np.linspace(0,np.pi,n); ph=np.linspace(0,2*np.pi,2*n)
    T,P=np.meshgrid(th,ph,indexing='ij'); d=np.stack([np.sin(T)*np.cos(P),np.sin(T)*np.sin(P),np.cos(T)],-1).reshape(-1,3)
    g=np.array([-s*.10+.02,-1,-.03]); g/=np.linalg.norm(g)
    a=np.arccos(np.clip(d@g,-1,1)); w=lin('#fffdf8'); c=np.tile(w,(len(d),1))
    down=np.clip(.5-d[:,2]*1.4,0,1)[:,None]
    iris=lin('#5a2208')*(1-down)+lin('#e08a22')*down
    m=lambda c,k,t:c*(1-t[:,None])+k*t[:,None]
    c=m(c,lin('#2a0f08'),1-step(.62,.645,a)); c=m(c,iris,1-step(.54,.57,a)); c=m(c,lin('#120605'),1-step(.33,.36,a))
    I=np.arange(n*2*n).reshape(n,2*n); f=np.stack([I[:-1,:-1],I[1:,:-1],I[1:,1:],I[:-1,1:]],-1).reshape(-1,4)
    o=obj('eye',d*ER+np.array([s*EX,-.655,EZ]),f,eyem,col=c)
    for off,r in(((-.30,.34),.056),((.24,-.28),.030)):
        h=g+np.array([off[0],0,off[1]]); h/=np.linalg.norm(h); p=np.array([s*EX,-.655,EZ])+h*(ER+.004)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=r); q=bpy.context.object
        q.scale=(1,1,.18); q.rotation_euler=Vector(h).to_track_quat('Z','Y').to_euler(); q.location=p; q.parent=HEAD; q.data.materials.append(shine)
        for pl in q.data.polygons: pl.use_smooth=True
eyem=mat('eye',rough=.35,coat=.08,vcol=True); shine=mat('shine','#ffffff',emit=1.2)
for s in(-1,1): eyeball(s)
def front(f,x,z,y0=-1.6):
    y=np.full_like(x,y0)
    for _ in range(60): y=y+np.clip(f(x,y,z),-.05,.2)*.7
    return y
def tube(name,pts,rad,m,flat=1,parent=HEAD,smooth=True,n=20,sub=10,facing=None):
    P=np.array(pts,float); R=np.array(rad,float); k=len(P); t=np.linspace(0,k-1,(k-1)*sub+1)
    def cr(A):
        A=np.array(A); i=np.clip(t.astype(int),0,k-2); u=(t-i)
        if A.ndim>1:u=u[:,None]
        a=A[np.maximum(i-1,0)];b=A[i];c=A[i+1];d=A[np.minimum(i+2,k-1)]
        return .5*((2*b)+(c-a)*u+(2*a-5*b+4*c-d)*u**2+(3*b-a-3*c+d)*u**3)
    C=cr(P); r=np.maximum(cr(R),.002); T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    F=np.array(facing if facing is not None else (0,-1,0),float)
    B=np.cross(T,F); B/=np.linalg.norm(B,axis=1)[:,None]; N=np.cross(B,T)
    a=np.linspace(0,2*np.pi,n,endpoint=False)
    V=(C[:,None]+r[:,None,None]*(B[:,None]*np.cos(a)[None,:,None]+flat*N[:,None]*np.sin(a)[None,:,None])).reshape(-1,3)
    f=[]
    for i in range(len(C)-1):
        for j in range(n): f.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    f=[tuple(q) for q in f]; me=obj(name,V,np.array(f),m,parent,smooth)
    return me
hairm=mat('hair','#2c2126',.36,coat=.35); browm=mat('brow','#3d2420',.55)
# 眉毛：粗，往內壓；右邊那條挑高
for s,rise in(() if GOG=='on' else ((-1,0),(1,.07))):
    xs=np.array([.13,.17,.28,.42,.57,.69]); zs=np.array([.335,.352,.395,.420,.398,.325])+rise*np.array([.5,.55,.8,1,1,.9])
    X=s*xs; Y=front(face,X,zs)-.045
    tube('brow',np.c_[X,Y,zs],[.006,.032,.044,.046,.035,.008],browm,flat=.75)
lash=mat('lash','#35160e',.6)
for s in(-1,1):
    pts=[]
    for th in np.radians(np.linspace(172,2,26)):
        q=np.linspace(0,.5,400); u=np.cos(th)*q; w=np.sin(th)*q-.0
        e=eye2(s*EX+s*u,EZ+w+.0,s); i=np.argmax(e>.014); pts.append((s*(EX+u[i]),EZ+w[i]))
    P=np.array(pts); P=np.array([P[max(0,i-1):i+2].mean(0) for i in range(len(P))]); Y=front(face,P[:,0],P[:,1]); Y=np.array([Y[max(0,i-2):i+3].mean() for i in range(len(Y))])-.004
    t=np.linspace(0,1,len(P)); tube('lash',np.c_[P[:,0],Y,P[:,1]],.030*np.sqrt(np.clip(np.sin(np.pi*(.02+.96*t)),0,1))*(1.15-.5*t),lash,flat=.7,sub=4)
# ================= 鼻樑上的 OK 繃：像封箱膠帶
def strip(name,c,ang,L,W,m,lift,round_=.05):
    nu,nv=70,24; u=np.linspace(-L/2,L/2,nu); v=np.linspace(-W/2,W/2,nv); U,V=np.meshgrid(u,v,indexing='ij')
    lim=np.maximum(np.abs(U)-(L/2-W/2),0); V=V*(np.sqrt(np.clip(1-(lim/(W/2))**2*.93,0,1)) if name!='pad' else 1)
    X=c[0]+U*np.cos(ang)-V*np.sin(ang); Z=c[1]+U*np.sin(ang)+V*np.cos(ang)
    Y=front(lambda x,y,z:smin(base(x,y,z),ell(x,y,z,(0,-.92,-.03),(.12,.13,.24)),.16),X,Z)
    Y=np.minimum(Y,front(face,X,Z))-lift
    I=np.arange(nu*nv).reshape(nu,nv); f=np.stack([I[:-1,:-1],I[1:,:-1],I[1:,1:],I[:-1,1:]],-1).reshape(-1,4)
    o=obj(name,np.stack([X,Y,Z],-1).reshape(-1,3),f,m); k=o.modifiers.new('s','SOLIDIFY'); k.thickness=.022; k.offset=0
    b=o.modifiers.new('b','SUBSURF'); b.levels=b.render_levels=1
# ================= 毛帽
TL=.16
def hatc(x,y,z):   # 帽子往後仰一點
    c,s=np.cos(TL),np.sin(TL); return x,y*c-z*s*-1*-1,y*s*-1*-1+z*c
def cap(x,y,z):
    x,y,z=hatc(x,y,z); a=np.arctan2(x,-y); rib=.022*np.abs(np.cos(a*13))*step(0,.6,np.hypot(x,y))
    return smax(ell(x,y,z,(0,.02,.30),(1.07,1.02,1.24))-rib,-(z-.45),.03)*.9
def cuff(x,y,z):
    x,y,z=hatc(x,y,z); a=np.arctan2(x,-y); r=np.hypot(x/1.045,(y-.01)/1.0)
    qx=np.abs(r-1.03)-.035; qz=np.abs(z-.60)-.085
    return (np.hypot(np.maximum(qx,0),np.maximum(qz,0))+np.minimum(np.maximum(qx,qz),0)-.075-.020*np.abs(np.cos(a*19)))*.9
wool=(26,.5)
sdf('cap',cap,(-1.25,-1.25,.1),(1.25,1.3,1.8),.016,mat('hat','#15336f',.85,sheen=.2,bump=wool))
sdf('cuff',cuff,(-1.3,-1.3,.1),(1.3,1.3,1.0),.014,mat('cuff','#fff1d6',.85,sheen=.3,bump=wool))
def faceted(name,c,r,sub,jit,m,seed,parent=HEAD,scale=(1,1,1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=r,location=c); o=bpy.context.object; rg=np.random.default_rng(seed)
    for v in o.data.vertices: v.co*=1+rg.uniform(-jit,jit)
    o.scale=scale; o.rotation_euler=rg.uniform(0,6,3); o.data.materials.append(m); o.parent=parent
    b=o.modifiers.new('b','BEVEL'); b.width=r*.05; b.segments=2; b.limit_method='NONE'
    return o
faceted('pom',(0.0,.34,1.70),.37,2,.05,mat('pom','#f3ecdd',.8,sss=.2,sheen=.3),3)
# ================= 推到帽子上的雪鏡
def gcoord(x,y,z):
    if GOG=='on':
        return np.arctan2(x,-(y-.01)),z-.045,ell(x,y,z,(0,.02,.08),(1.03,1.03,1.30))
    x,y,z=hatc(x,y,z); a=np.arctan2(x,-(y-.01)); R=ell(x,y,z,(0,.02,.30),(1.07,1.02,1.24)); return a*1.0,z-.84,R
def rr(s,w,W,H,r):
    n=np.exp(-(s/.13)**2)*.09               # 鼻樑的缺口
    w=w-n*.5; q=np.abs(s)-(W-r); p=np.abs(w)-(H-n*.5-r)
    return np.hypot(np.maximum(q,0),np.maximum(p,0))+np.minimum(np.maximum(q,p),0)-r
def frame(x,y,z):
    s,w,R=gcoord(x,y,z); d=rr(s,w,*((.84,.375,.24) if GOG=='on' else (.64,.245,.16))); d=np.abs(d+.045)-.045
    return smax(smax(d,np.abs(R-.14)-.14,.05),y-.3,.02)*.8
def lens(x,y,z):
    s,w,R=gcoord(x,y,z); d=rr(s,w,*((.78,.315,.19) if GOG=='on' else (.58,.185,.12))); return smax(smax(d,R-.235,.03),-(R-.02),.01)*.8
def strap(x,y,z):
    s,w,R=gcoord(x,y,z); return smax(np.abs(w)-.10,np.abs(R-(.13 if GOG=='on' else .05))-.045,.03)*.8
gold=mat('gold','#ffbe1f',.32,coat=.6)
sdf('frame',frame,(-1.5,-1.6,-.6),(1.5,.3,1.6),.013,gold)
sdf('strap',strap,(-1.4,-1.4,-.4),(1.4,1.4,1.5),.016,mat('strap','#ffbe1f',.7))
# 鏡片裡映著追上來的雪崩
def lenscol(x,y,z):
    s,w,R=gcoord(x,y,z)
    if GOG=='on': s,w=s/1.35,w/1.7
    t=step(-.2,.2,w)[:,None]; c=lin('#12b4ee')*(1-t)+lin('#0767c9')*t
    hill=-.075+.16*np.exp(-((s-.22)/.17)**2)+.10*np.exp(-((s+.30)/.15)**2)+.035*np.abs(np.sin(s*17))
    k=(1-step(-.008,.008,w-hill))[:,None]; c=c*(1-k)+lin('#f4fbff')*k
    k=(1-step(-.008,.008,w-(hill-.085)))[:,None]; c=c*(1-k)+lin('#a5dcf7')*k
    g=np.maximum(1-step(.037,.053,np.abs(s+w*.55+.16)),1-step(.010,.026,np.abs(s+w*.55+.03)))[:,None]*.45
    return c*(1-g)+g
sdf('lens',lens,((-1.2,-1.5,-.5) if GOG=='on' else (-1.0,-1.45,.6)),((1.2,-.3,.6) if GOG=='on' else (1.0,-.5,1.45)),.0062,mat('lens',rough=.3,coat=.12,vcol=True),lenscol)
# ================= 頭髮
# 後腦杓和兩側的頭髮，蓋住耳朵上緣
def shell(x,y,z):
    a=np.arctan2(x,y); d=ell(x,y,z,(0,.10,.06),(1.07,1.0,1.06))-.012*np.abs(np.cos(a*9))
    d=smin(d,ell(x,y,z,(0,.35,-.45),(.80,.62,.55)),.2)
    return smax(d,-(y+.10+.25*np.clip(z,-1,1)),.05)
sdf('shell',shell,(-1.3,-.6,-1.2),(1.3,1.3,1.2),.018,hairm)
def lock(p,r,f=.5,facing=None): tube('lock',p,r,hairm,flat=f,facing=facing)
# 瀏海：整片往旁邊撥，一撮疊一撮
for X,Z,R,lift in [
    ([.40,.30,.16,.03],[.80,.66,.54,.47],[.10,.125,.085,.008],.06),
    ([.20,.08,-.07,-.20],[.80,.66,.54,.455],[.11,.13,.09,.008],.08),
    ([-.02,-.15,-.31,-.45],[.80,.66,.54,.46],[.11,.13,.09,.008],.06),
    ([-.24,-.39,-.55,-.69],[.80,.64,.48,.34],[.12,.14,.10,.008],.05),
    ([-.46,-.61,-.76,-.88],[.74,.55,.36,.14],[.14,.15,.11,.01],.04),
    ([.34,.46,.58,.69],[.80,.68,.57,.49],[.11,.125,.085,.008],.05),
    ([.52,.66,.80,.90],[.76,.58,.40,.18],[.14,.15,.11,.01],.04)]:
    X,Z=np.array(X),np.array(Z); Y=np.maximum(front(base,np.clip(X,-.93,.93),Z)-lift,-1.1); lock(np.c_[X,Y,Z],R)
# 耳朵前面兩撮，到下巴
for s in(-1,1):
    lock([(s*.84,-.44,.55),(s*.97,-.36,.12),(s*1.00,-.34,-.34),(s*.90,-.42,-.80)],[.15,.17,.13,.01],.55,(s*.6,-1,0))
    lock([(s*.95,-.18,.50),(s*1.07,-.12,.05),(s*1.08,-.10,-.40),(s*1.02,-.18,-.74)],[.15,.17,.13,.01],.6,(s,-.6,0))
# 低馬尾：從脖子後面綁起來，被風吹到旁邊
def tail(P,tie):
    P=np.array(P,float); T=P[1]-P[0]; T/=np.linalg.norm(T); U=np.cross(T,(0,-1,0)); U/=np.linalg.norm(U)
    for o,d,k,rr_,end in [(0,0,1,.25,0),(.13,-.10,.97,.18,.10),(-.13,-.10,.95,.19,-.12),(.20,.05,.84,.14,.24),(-.21,.05,.86,.14,-.26),(.03,-.19,.90,.13,.04),(.09,-.20,.80,.10,.16),(-.08,-.19,.82,.10,-.16)]:
        Q=[]; n=len(P)
        for i,p in enumerate(P):
            t=i/(n-1); q=P[0]+(p-P[0])*(1-(1-k)*t); w=np.sin(np.pi*min(1,t*1.15+.02))
            Q.append(q+U*(o*w+end*t*t)+np.array([0,d*w,0]))
        tube('tail',Q,[.10,rr_*.85,rr_,rr_*.85,.012],hairm,flat=.8)
    bpy.ops.mesh.primitive_torus_add(major_radius=.15,minor_radius=.085); o=bpy.context.object; o.location=P[0]+T*.10; o.rotation_euler=Vector(T).to_track_quat('Z','Y').to_euler(); o.data.materials.append(tie); o.parent=HEAD
    for p in o.data.polygons:p.use_smooth=True
tail([(-1.02,.10,-.50),(-1.28,.02,-.66),(-1.48,.0,-.62),(-1.60,.0,-.36),(-1.56,.05,.02)],gold)
# ================= 圍巾、外套、包裹（不跟著頭歪）
B=None
def scarf(x,y,z):
    a=np.arctan2(x,-y); rib=.022*np.abs(np.cos(a*17))
    def ring(c,R,h,t,tx,ty):
        r=np.hypot(x,(y-.02)*1.04)-R; q=z-c-tx*x-ty*y; return np.hypot(r/1.0,q/h)*.9*1-t
    return smin(ring(-1.20,.70,1,.20,.10,-.04)-rib,ring(-1.36,.74,1,.17,-.05,.0)-rib,.02)*.85
def scol(x,y,z):
    return np.tile(lin('#ffc22a'),(len(x),1))
sdf('scarf',scarf,(-1.3,-1.25,-1.85),(1.3,1.25,-.7),.018,mat('scarf',rough=.85,vcol=True,sheen=.4,bump=(22,.6)),scol,parent=None)
red=mat('jacket','#e5195f',.5,coat=.12,sheen=.2)
def jac(x,y,z):
    d=None
    for i,(zc,rx) in enumerate([(-1.60,1.36),(-1.93,1.62),(-2.42,1.80)]):
        e=ell(x,y,z,(0,.15,zc),(rx,.90+.05*i,.30)); d=e if d is None else smin(d,e,.035)
    return d*.8
sdf('jacket',jac,(-2.1,-1.1,-2.9),(2.1,1.3,-1.3),.03,red,parent=None)
def rbox(name,size,loc,rot,m,bev=.04,parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(m); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=4; o.parent=parent; return o
BX=bpy.data.objects.new('box',None); S.collection.objects.link(BX)
card=mat('card','#d3955a',.75,bump=(9,.15)); tape=mat('tape','#e8352a',.35,coat=.3); pap=mat('paper','#fff8ea',.7)
rbox('b',(1.5,1.1,1.35),(0,0,0),(0,0,0),card,.05,BX); rbox('t',(.26,1.13,1.38),(0,0,0),(0,0,0),tape,.05,BX); 
rbox('p',(.36,.02,.30),(.45,-.56,.30),(0,0,0),pap,.01,BX)
BX.location=(1.12,1.15,-.50); BX.rotation_euler=(-.05,.16,.28)
mint=mat('mint','#6fe0c8',.5,coat=.12,sheen=.2); navy=mat('navy','#232c5c',.6,sheen=.3)
def roll(x,y,z): return ell(x,y,z,(0,.15,-1.765),(1.46,1.0,.075))*.8
sdf('stripe',roll,(-2.0,-1.1,-2.1),(2.0,1.3,-1.5),.02,mint,parent=None)
if WAVE:   # 舉起手套跟你打招呼
    M=(1.20,-.95,-.66); TW=.22
    def glove(x,y,z):
        c,s=np.cos(TW),np.sin(TW); X=x-M[0]; Z=z-M[2]; u=X*c-Z*s; w=X*s+Z*c; v=y-M[1]
        d=smin(ell(u,v,w,(0,0,.05),(.27,.17,.31)),ell(u,v,w,(-.28,-.06,-.04),(.11,.13,.19)),.07)
        return d*.9
    sdf('glove',glove,(.5,-1.4,-1.3),(1.8,-.5,-.1),.010,mat('glove','#2f3a78',.8,sheen=.3,bump=(22,.3)),parent=None)
    def turned(x,y,z):
        c,s=np.cos(TW),np.sin(TW); X=x-M[0]; Z=z-M[2]; return X*c-Z*s,y-M[1],X*s+Z*c
    def cf(x,y,z):
        u,v,w=turned(x,y,z); return (np.hypot(np.hypot(u,v*1.25)-.16,w+.31)-.085)*.8
    sdf('mcuff',cf,(.5,-1.5,-1.5),(1.9,-.4,-.6),.010,mint,parent=None)
    tube('arm',[(1.14,-.95,-.99),(1.06,-.90,-1.25),(.96,-.72,-1.60),(.80,-.4,-2.0)],[.17,.25,.31,.33],red,parent=None)
# ================= 後面追上來的雪崩
snow=mat('snow','#e6f2fb',.7,sss=.3)
rg=np.random.default_rng(11)
for i in range(110):
    a=rg.uniform(-1,1); x=a*3.3; top=-.35+.55*abs(a)**1.5+.25*math.sin(i*2.1)
    r=rg.uniform(.35,.75); faceted('sn',(x,rg.uniform(2.4,3.6),top-rg.uniform(0,2.6)),r,2,.07,snow,i,None)
for i,(x,y,z,r) in enumerate([(-1.75,1.5,.72,.10),(-2.05,2,.45,.17),(1.95,1.8,1.05,.15),(-1.35,1.8,1.25,.07),(1.55,1.5,1.45,.08),(-1.62,.3,-1.0,.13)]): faceted('fl',(x,y,z),r,1,.1,snow,100+i,None)
HEAD.rotation_euler=Euler((math.radians(3),math.radians(-9),math.radians(14)),'XYZ')
# ================= 燈、鏡頭
S.world=bpy.data.worlds.new('w'); S.world.use_nodes=True; n=S.world.node_tree.nodes;l=S.world.node_tree.links
bg=n['Background']; lp=n.new('ShaderNodeLightPath'); mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'
tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); rp=n.new('ShaderNodeValToRGB')
l.new(tc.outputs['Window'],sp.inputs[0]); l.new(sp.outputs['Y'],rp.inputs[0])
rp.color_ramp.elements[0].position=.30; rp.color_ramp.elements[0].color=(*lin('#8fe0ff'),1); rp.color_ramp.elements[1].color=(*lin('#1e9bf0'),1)
mx.inputs['A'].default_value=(.62,.80,1,1); l.new(lp.outputs['Is Camera Ray'],mx.inputs['Factor']); l.new(rp.outputs['Color'],mx.inputs['B']); l.new(mx.outputs['Result'],bg.inputs['Color'])
bg.inputs['Strength'].default_value=1
# 環境光弱一點，背景維持原本的亮度
mm=n.new('ShaderNodeMath'); mm.operation='MULTIPLY_ADD'; mm.inputs[1].default_value=.66; mm.inputs[2].default_value=.34; l.new(lp.outputs['Is Camera Ray'],mm.inputs[0]); l.new(mm.outputs[0],bg.inputs['Strength'])
def area(loc,to,size,e,c):
    d=bpy.data.lights.new('a','AREA'); d.size=size; d.energy=e; d.color=c; o=bpy.data.objects.new('a',d); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((-4,-5,5),(0,0,0),2.2,520,(1,.93,.82)); area((.5,-7,-1.2),(0,0,0),3.5,215,(1,.95,.9)); area((5,-4,.5),(0,0,-.3),4,70,(.75,.88,1)); area((3.5,3.2,3.5),(0,0,.2),2,650,(.85,.95,1)); area((-4,2.5,1),(0,0,0),2,260,(.8,.93,1)); area((0,2,7),(0,3,0),4,160,(1,1,1))
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; cam.lens=70
co.location=(0,-8.6,-.35); co.rotation_euler=(Vector((.03,0,.13))-co.location).to_track_quat('-Z','Y').to_euler(); cam.sensor_width=36*float(sys.argv[5] if len(sys.argv)>5 else .87)
S.render.engine='CYCLES'; S.cycles.samples=SPP; S.cycles.use_denoising=True; S.cycles.max_bounces=5
S.render.resolution_x=S.render.resolution_y=RES; S.view_settings.view_transform='Standard'; S.view_settings.look='None'
S.render.filepath=OUT; bpy.ops.render.render(write_still=True)
