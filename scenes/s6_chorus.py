import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); rnd=random.Random(21); V=Vector
src=load(['Hand  - Realistic'])[0]; base=bake(src,'hand'); bpy.data.objects.remove(src); center(base)
# continue the wrist into a long forearm
bm=bmesh.new(); bm.from_mesh(base.data); top=max(v.co.z for v in bm.verts); bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(v.co.z>top-.004 for v in f.verts)],context='FACES'); ed=[e for e in bm.edges if e.is_boundary]; print('BOUND',len(ed),len(bm.verts))
for k in range(16):
    r=bmesh.ops.extrude_edge_only(bm,edges=ed); vs=[g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]; c=sum((v.co for v in vs),V())/len(vs)
    for v in vs: v.co.z+=.035; f=1+.028*math.sin(min(1,k/9)*math.pi/2); v.co.x=c.x+(v.co.x-c.x)*f; v.co.y=c.y+(v.co.y-c.y)*f
    ed=[g for g in r['geom'] if isinstance(g,bmesh.types.BMEdge) and g.is_boundary]
bm.normal_update(); bm.to_mesh(base.data); bm.free(); v=verts(base); v*=6.2; setverts(base,v); smooth(base); base.hide_render=True
porc=mat('porc',(.60,.61,.64),.2,coat=.6,sss=.1,sssr=(.6,.7,1)); chrome=mat('chrome',(.82,.85,.9),.05,1); blk=mat('blk',(.012,.013,.016),.16,coat=.8); rd=mat('rd',(.50,.008,.005),.2,coat=.6)
core=V((0,9.5,.0)); camera((0,-6.5,0),(0,0,0),40)
def hand(pos,tgt,m,roll,sc,mir):
    o=bpy.data.objects.new('h',base.data.copy()); link(o); setmat(o,m); d=(V(tgt)-V(pos)).normalized(); o.rotation_euler=(d.to_track_quat('-Z','Y')@Euler((rnd.uniform(-.25,.25),rnd.uniform(-.2,.2),roll)).to_quaternion()).to_euler(); o.location=pos; o.scale=(sc*mir,sc,sc); return o
rings=[(-3.6,5,1.50,.62),(-.8,7,1.95,.86),(2.0,9,2.15,1.0),(4.8,11,2.35,1.0),(7.6,13,2.5,1.0)]
for ri,(y,n,R,sc) in enumerate(rings):
    for i in range(n):
        a=(i+rnd.uniform(-.18,.18))/n*6.2832+ri*.55+.4; p=V((math.cos(a)*R*.86,y+rnd.uniform(-.5,.5),math.sin(a)*R*1.12)); q=rnd.random()
        m=rd if (ri,i)==(1,2) else chrome if q<.22 else blk if q<.42 else porc; hand(p,V((0,y+2.6+ri*.3,0))+V((rnd.uniform(-.3,.3),0,rnd.uniform(-.3,.3))),m,rnd.uniform(0,6.28),sc*rnd.uniform(.9,1.08),rnd.choice([1,-1]))
# sliced sun
for i in range(15):
    z=-1.02+i*.146; r=math.sqrt(max(0,1.09**2-z*z)); bpy.ops.mesh.primitive_cylinder_add(vertices=128,radius=r,depth=.066,location=core+V((.10*math.sin(i*2.1),0,z)),rotation=(math.radians(8),0,0)); o=bpy.context.object; setmat(o,emis('sl%d'%i,(.0015,.035,1) if i%4 else (.55,.8,1),4 if i%4 else 4))
torus(1.75,.018,core+V((0,1,0)),(math.pi/2,0,0),emis('rg',(.55,.8,1),6)); torus(3.4,.02,core+V((0,5,0)),(math.pi/2,0,0),emis('rg2',(.01,.1,1),7))
con=concrete('w',(.05,.055,.065),.5)
for i in range(9): torus(4.1,.42,(0,-3+i*2.6,0),(math.pi/2,0,0),con,12,6)
point(core+V((0,-1.6,0)),1500,(.12,.34,1),.8); point((0,3.2,0),170,(.35,.6,1),.6); area((-2.4,-6.2,3.0),(0,0,0),1.2,260,(.92,.96,1)); area((2.6,-6.0,-2.2),(0,0,0),.8,60,(1,.14,.06))
render('chorus',exposure=.1,bloom=.06,thr=1.2,haze=((.02,.09,.24),6,24,.8),look='AgX - High Contrast',sat=1.1,near=1.6,far=22)
