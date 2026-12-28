import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); rnd=random.Random(5); V=Vector
C=V((0,24,7.2)); R0,R1=2.75,9.2
def emi_ramp(name,k): 
    c={'ice':(.45,.72,1),'blue':(.012,.10,1),'deep':(.004,.022,.30),'bone':(1,.86,.70),'red':(1,.025,.01)}[name]; return emis(name,c,k)
mats=[emi_ramp('ice',1.25),emi_ramp('blue',1.7),emi_ramp('deep',1.4),emi_ramp('bone',1.0),emi_ramp('red',1.6)]
def curves(lines,m,bev):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=1
    for pts,rad in lines:
        sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
        co=np.ones((len(pts),4)); co[:,:3]=pts; sp.points.foreach_set('co',co.ravel()); sp.points.foreach_set('radius',np.asarray(rad)*bev)
    o=link(bpy.data.objects.new('c',cu)); cu.materials.append(m)
groups={i:[] for i in range(5)}; N=5200 if FINAL else 2600
for i in range(N):
    a=i*2.39996; ty=rnd.random(); inner=ty<.34
    r0=R0*rnd.uniform(.98,1.06) if inner else rnd.uniform(4.0,5.6); r1=rnd.uniform(4.2,5.2) if inner else R1*rnd.uniform(.9,1.02); k=26; ph=rnd.uniform(0,9)
    rs=np.linspace(r0,r1,k); w=np.array([noise.noise(V((math.cos(a)*2.2,math.sin(a)*2.2,r*.55)))*.16+noise.noise(V((ph,r*1.1,2)))*.05 for r in rs])
    A=a+w; dep=-.9*np.sin((rs-R0)/(R1-R0)*math.pi)-rnd.uniform(0,.8)+ (rs/R1)**4*.9
    pts=np.stack([C.x+np.cos(A)*rs,C.y+dep,C.z+np.sin(A)*rs],-1); t=np.linspace(0,1,k); rad=(np.sin(t*math.pi)**.5*.8+.2)*rnd.uniform(.4,1.3)
    band=noise.noise(V((math.cos(a)*1.4,math.sin(a)*1.4,4))); q=rnd.random()
    g=(3 if q<.13 else 0 if q<.62 else 1) if inner else (1 if q<.50 else 2 if q<.80 else 0 if q<.965-.1*band else 4)
    groups[g].append((pts,rad))
for g,l in groups.items():
    if l: curves(l,mats[g],.017)
# collarette + pupil + limbus
for q in range(5):
    k=720; rr=4.65+q*.07; pts=[]; 
    for i in range(k+1): a=i/k*6.2832; r=rr+.26*noise.noise(V((math.cos(a)*5,math.sin(a)*5,q*.4)))+.10*abs(math.sin(a*37+q)); pts.append((C.x+math.cos(a)*r,C.y-1.25-q*.04,C.z+math.sin(a)*r))
    curves([(np.array(pts),np.ones(k+1))],mats[3 if q%2 else 0],.014)
blk=mat('blk',(.002,.002,.003),.03,coat=1); sphere(R0*1.02,C+V((0,.25,0)),blk,6,(1,.35,1))
torus(R0*1.03,.035,C+V((0,-.35,0)),(math.pi/2,0,0),emi_ramp('ice',7)); torus(R1*1.06,.55,C+V((0,.3,0)),(math.pi/2,0,0),mat('limb',(.004,.006,.012),.4)); torus(R1*1.135,.022,C+V((0,-.5,0)),(math.pi/2,0,0),emi_ramp('blue',9))
bpy.ops.mesh.primitive_circle_add(vertices=128,radius=R1*1.03,fill_type='NGON',location=C+V((0,1.0,0)),rotation=(math.pi/2,0,0)); setmat(bpy.context.object,emis('back',(.002,.012,.07),1.0))
# flooded floor, causeway, figure
box((160,160,.1),(0,40,-.05),m=water(.9,.10)); stone=concrete('stone',(.05,.053,.06),.5)
for i in range(11): box((1.5-rnd.random()*.2,1.0,.16),(rnd.uniform(-.06,.06),-3.0+i*1.32,.05),(0,0,rnd.uniform(-.03,.03)),stone,.02)
cl=mat('cloak',(.018,.019,.022),.62); bump(cl,40,.3,4,.01); cloak(1.95,(0,4.9,.13),cl,2,0)
# monolith frame in the foreground, columns marching back
for sx in (-1,1):
    for i in range(6): box((1.0,.9,26),(sx*(3.1+i*1.55),2.5+i*4.0,8),(0,0,sx*.12),stone,.04); 
    for i in range(6): box((.03,.03,26),(sx*(2.58+i*1.55),2.05+i*4.0,8),m=emis('e%d%d'%(i,sx),(.01,.09,1),2.2 if i in(1,4) else 0))
camera((.0,-5.2,1.02),(0,24,5.55),40)
con2=concrete('near',(.035,.037,.043),.45)
for i in range(30):
    d=rnd.uniform(1.0,5.5); u=rnd.choice([-1,1])*rnd.uniform(.42,1.08); shard(rnd.uniform(.02,.085)*(.5+d*.35),atlens(u,rnd.uniform(-.75,1.05),d),con2,i,.45)
for sx,dx in ((-1,0),(1,.3)): 
    for q in range(3): 
        pts=[atlens(sx*(1.15-q*.13-.35*math.sin(t*math.pi)*(.5+q*.3)),1.3-2.7*t,1.5+q*.5+dx) for t in np.linspace(0,1,40)]; tube(pts,.008+.004*q,mat('cab',(.01,.01,.012),.35))
area((0,-1,9),(0,5,1),2,240,(.6,.8,1)); area((-4,-4,3),(0,0,1),1.5,120,(.5,.72,1)); area((3,-5,1.5),(.5,-1,.8),.8,22,(1,.10,.04)); L=area((0,16,4),(0,4,1.4),6,900,(.35,.62,1)); L.visible_glossy=False
render('iris',exposure=.25,bloom=.06,thr=1.0,haze=((.02,.07,.15),6,60,.45),look='AgX - High Contrast',sat=1.12,near=1.0,far=26)
