import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); rnd=random.Random(11)
V=Vector
fab=mat('fabric',(.60,.61,.62),.78); bump(fab,14,.55,7,.02); bump(fab,220,.25,2,.002)
shell=mat('shell',(.78,.79,.80),.22,coat=.6); grey=mat('grey',(.10,.105,.115),.5); bump(grey,60,.3,3,.004); red=mat('red',(.55,.015,.008),.5); steel=mat('steel',(.6,.62,.66),.22,1); gold=mat('gold',(1.0,.50,.13),.045,1); black=mat('black',(.012,.012,.014),.35)
def limb(pts,rs,folds,out):
    P=[V(p) for p in pts]; seg=[(P[i+1]-P[i]).length for i in range(len(P)-1)]; L=sum(seg); n=int(L/.012); 
    for k in range(n+1):
        d=k/n*L; i=0
        while i<len(seg)-1 and d>seg[i]: d-=seg[i]; i+=1
        t=min(1,d/seg[i]); p=P[i].lerp(P[i+1],t); g=k/n; r=np.interp(g,np.linspace(0,1,len(rs)),rs)
        near=min(abs(g*L-sum(seg[:q])) for q in range(1,len(seg))) if len(seg)>1 else 9
        w=folds*(math.exp(-(near/.16)**2)*.13+.022); r*=1+w*math.sin(k*.012*2*math.pi/.075)+.05*noise.noise(p*5); out.append((p,r))
    return out
S=[]
pel=(0,.12,-.34); ch=(0,0,.24)
limb([pel,(0,.03,-.05),ch],[.255,.275,.31],.5,S)
LS,LE,LH=(.33,0,.40),(.66,-.42,.50),(.74,-1.02,.72); RS,RE,RH=(-.33,.02,.40),(-.80,.06,.56),(-1.08,-.18,1.02)
limb([LS,LE,LH],[.185,.155,.15,.115],1,S); limb([RS,RE,RH],[.185,.155,.15,.115],1,S)
LK,LF=(.40,-.36,-.78),(.52,.10,-1.26); RK,RF=(-.36,.02,-.98),(-.52,.48,-1.44)
limb([(.17,.12,-.40),LK,LF],[.215,.19,.17,.135],1,S); limb([(-.17,.12,-.40),RK,RF],[.215,.19,.17,.135],1,S)
bm=bmesh.new()
for p,r in S: bmesh.ops.create_icosphere(bm,subdivisions=3,radius=r,matrix=Matrix.Translation(p))
me=bpy.data.meshes.new('suit'); bm.to_mesh(me); bm.free(); suit=link(bpy.data.objects.new('suit',me))
mod_apply(suit,'REMESH',mode='VOXEL',voxel_size=.0075 if FINAL else .012,use_smooth_shade=True); mod_apply(suit,'SMOOTH',factor=.5,iterations=5)
v=verts(suit); nr=np.empty(len(v)*3); suit.data.vertices.foreach_get('normal',nr); nr=nr.reshape(-1,3)
dsp=np.array([noise.noise(V(p)*6)*.022+abs(noise.noise(V((p[0]*13,p[1]*13,p[2]*22))))*-.026 for p in v]); setverts(suit,v+nr*dsp[:,None]); setmat(suit,fab); smooth(suit)
parts=[suit]
def ring(a,b,t,r,m,w=.022): 
    p=V(a).lerp(V(b),t); q=(V(b)-V(a)).to_track_quat('Z','Y').to_euler(); o=torus(r,w,p,q,m,96,14); parts.append(o); return o
for a,b,r in ((LE,LH,.125),(RE,RH,.125)): ring(a,b,.93,r,steel,.022); ring(a,b,.99,r*.92,red,.02)
for a,b,r in ((LS,LE,.182),(RS,RE,.182)): ring(a,b,.42,r,red,.016); ring(a,b,.50,r*.985,red,.010)
for a,b,r in ((LK,LF,.150),(RK,RF,.150)): ring(a,b,.90,r,steel,.024)
ring((.1,.1,-.40),LK,.48,.215,red,.016); ring((-.1,.1,-.40),RK,.48,.212,red,.016)
# waist ring, chest unit
parts.append(torus(.285,.026,(0,.05,-.13),(.12,0,0),steel,128,14))
def pb(size,loc,m,b=.02,rot=(0,0,0)): o=box(size,loc,rot,m,b); parts.append(o); return o
pb((.36,.16,.26),(0,-.30,.20),shell,.03,(-.05,0,0)); pb((.13,.03,.08),(-.08,-.385,.24),black,.008); pb((.10,.03,.10),(.09,-.385,.21),grey,.008)
for i in range(4): parts.append(sphere(.013,(-.13+i*.035,-.402,.15),emis('i%d'%i,((.02,.2,1) if i<3 else (1,.03,.01)),9),3))
for i in range(3): 
    bpy.ops.mesh.primitive_cylinder_add(radius=.02,depth=.05,location=(.05+i*.045,-.39,.13),rotation=(math.pi/2,0,0)); o=bpy.context.object; setmat(o,steel); parts.append(o)
pb((.66,.32,.92),(0,.42,.22),shell,.05); pb((.5,.1,.3),(0,.6,.35),grey,.03)
# hoses
for sx in (-1,1):
    for q in range(2):
        a=V((sx*(.13+q*.03),-.33,.10-q*.05)); b=V((sx*.36,-.18-q*.05,-.06-q*.07)); c=V((sx*.40,.28,.05)); pts=[(1-t)**3*a+3*(1-t)**2*t*(a+V((sx*.10,-.22,-.12)))+3*(1-t)*t*t*(b+V((sx*.12,-.1,0)))+t**3*c for t in np.linspace(0,1,60)]
        parts.append(tube(pts,.022,red if q else grey))
# helmet: opaque shell + gold visor
hc=V((0,-.10,.76)); hr=Euler((.22,.10,.05))
helm=sphere(.335,hc,shell,6,(.96,1.0,1.02)); vis=sphere(.318,hc+V((0,-.045,.0)),gold,6,(.93,1.0,.86)); 
parts+= [helm,vis]; 
rim=torus(.292,.021,hc+V((0,-.115,.0)),(math.pi/2,0,0),grey,160,14); rim.scale=(.975,.89,1); parts.append(rim)
parts.append(torus(.25,.035,(0,-.04,.50),(.1,0,0),steel,128,16))
for sx in (-1,1): 
    pb((.07,.17,.12),(sx*.335,-.13,.86),shell,.018); parts.append(sphere(.028,(sx*.335,-.222,.86),emis('hl',(.7,.88,1),26),4,(1,.35,1)))
# gloves from the CC0 hand, boots
def glove(at,frm,mir,roll):
    o=load(['Hand  - Realistic'])[0]; g=bake(o,'glove'); bpy.data.objects.remove(o); center(g); vv=verts(g); vv*=1.85; vv[:,2]-=vv[:,2].max(); vv[:,0]*=mir
    nn=np.empty(len(vv)*3); g.data.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3); nn[:,0]*=mir; setverts(g,vv+nn*.016*(1 if mir>0 else 1))
    if mir<0: g.data.flip_normals()
    d=(V(at)-V(frm)).normalized(); g.rotation_euler=(d.to_track_quat('-Z','Y')@Euler((0,0,roll)).to_quaternion()).to_euler(); g.location=V(at)-d*.05; setmat(g,grey); smooth(g); parts.append(g)
glove(LH,LE,1,2.6); glove(RH,RE,-1,.4)
for f,k in ((LF,LK),(RF,RK)):
    d=(V(f)-V(k)).normalized(); p=V(f)+d*.10; q=d.to_track_quat('-Z','Y').to_euler(); o=sphere(.15,p+V((0,-.06,0)),shell,5,(.86,1.5,.72)); o.rotation_euler=q; parts.append(o); o=sphere(.155,p+d*.055+V((0,-.06,0)),grey,5,(.88,1.52,.38)); o.rotation_euler=q; parts.append(o)
root=link(bpy.data.objects.new('root',None))
for o in parts: o.parent=root
root.rotation_euler=(math.radians(-24),math.radians(20),math.radians(10)); root.location=(-.05,0,.02); root.scale=(1.12,)*3
# tunnel of light
dark=mat('dark',(.02,.022,.028),.32,coat=.3); con=concrete('rib',(.045,.05,.06),.5)
cols=[((.55,.80,1),9),((.01,.09,1),8),((.55,.80,1),9),((.01,.09,1),8),((1,.02,.008),8)]
for i in range(17):
    y=-2.7+i*2.15*(1+i*.02); c,p=cols[i%5]; torus(2.75,.026 if i%5!=1 else .05,(0,y,0),(math.pi/2,0,0),emis('r%d'%i,c,p),256,12)
    torus(3.1,.17,(0,y+.55,0),(math.pi/2,0,0),con,160,8)
    for k in range(24):
        a=k/24*6.2832+(i%2)*.13; 
        if (k*7+i*5)%6<4 and i>0: box((.62,1.5,.12),(math.cos(a)*3.12,y+1.1,math.sin(a)*3.12),(0,-a+math.pi/2,0),dark,.02)
sphere(9,(0,74,0),emis('planet',(.16,.42,.8),2.2),6)
camera((.12,-5.35,.05),(.12,0,.05),41,math.radians(5))
for i in range(38):
    d=rnd.uniform(1.0,3.6); u,vv=rnd.uniform(-1.05,1.05),rnd.uniform(-1.05,1.05)
    if abs(u)<.55 and abs(vv)<.7: u=math.copysign(rnd.uniform(.7,1.05),u)
    shard(rnd.uniform(.008,.035)*(d*.6),atlens(u,vv,d),rnd.choice([steel,shell,gold]),i,.4)
# severed tether drifting past the lens
pts=[]; 
for t in np.linspace(0,1,260):
    a=V((-.30,.45,-.1)); b=atlens(-1.25,-.72,1.5); m1=V((-1.9,-.4,-1.3)); m2=atlens(.35,-1.25,1.7)
    p=(1-t)**3*a+3*(1-t)**2*t*m1+3*(1-t)*t*t*m2+t**3*b; p+=V((math.sin(t*42),math.cos(t*42),math.sin(t*42+1)))*.028; pts.append(p)
tube(pts,.013,red)
area((-2.2,-4.2,2.6),(0,0,.2),1.0,230,(.92,.96,1)); area((2.3,-1.6,-1.8),(0,0,0),1.0,150,(.05,.2,1)); area((0,5,2.2),(0,0,.3),2.4,420,(.45,.72,1)); area((2.0,-3.8,1.2),(0,0,.4),.5,22,(1,.12,.05))
render('descent',exposure=.05,bloom=.05,thr=1.3,haze=((.03,.10,.26),7,46,.8),look='AgX - High Contrast',sat=1.12,near=1.2,far=40)
