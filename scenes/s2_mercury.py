import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
from mathutils.bvhtree import BVHTree
s=reset(); rnd=random.Random(3)
h=head('sculpting'); center(h,3.5); h.rotation_euler=(math.radians(-6),math.radians(7),math.radians(-20)); h0=h; h=bake(h); bpy.data.objects.remove(h0); smooth(h)
bm=bmesh.new(); bm.from_mesh(h.data); bvh=BVHTree.FromBMesh(bm); bm.free()
setmat(h,mat('porc',(.56,.57,.60),.24,coat=.6,sss=.08,sssr=(.6,.7,1)))
# heightfield: head pressed through a curtain of liquid metal that falls away into a deep bowl
nx,nz=(900,1200) if FINAL else (450,600); W,H=9.5,12.5
xs=np.linspace(-W/2,W/2,nx); zs=np.linspace(-H/2,H/2,nz); hf=np.full((nz,nx),-9.0)
for j,zc in enumerate(zs):
    if abs(zc)>1.9: continue
    for i,x in enumerate(xs):
        if abs(x)>1.7: continue
        r=bvh.ray_cast(Vector((x,-6,zc+.25)),Vector((0,1,0)))
        if r[0]: hf[j,i]=-r[0].y
X,Z=np.meshgrid(xs,zs)
import grade as G
def bl(a,s): return G.blur(a[...,None].astype(np.float32),s)[...,0]
mask=(hf>-8); base=np.where(mask,hf,-1.6)
# surface tension: outside the face the film relaxes outward in smooth skirts
k=nx/900; skirt=base.copy(); prev=skirt
for sg in (5,11,24,46): prev=np.maximum(skirt if sg==5 else prev,bl(prev,sg*k)); 
rr=np.sqrt((X/1.25)**2+((Z-.1)/1.62)**2)
film=-1.15-.55*np.clip(rr-1,0,9)**1.25
rip=.16*np.sin((rr-1)*11.5)*np.exp(-np.clip(rr-1,0,9)*.62)*np.clip((rr-1)*2.2,0,1)
ang=np.arctan2(Z,X); rip*=1+.35*np.sin(ang*3+rr*2)
flow=np.array([[noise.noise(Vector((x*.55,z*.55,1.3)))*.32+noise.noise(Vector((x*1.5+4,z*1.5,3)))*.07 for x in xs[::6]] for z in zs[::6]])
flow=bl(np.kron(flow,np.ones((6,6)))[:nz,:nx],5*k)*np.clip((rr-.85)*1.6,0,1)
bgf=film+rip+flow
neck=np.clip((-1.02-Z+.10*np.sin(X*3.1))/.42,0,1); neck=neck*neck*(3-2*neck)*np.exp(-(X/1.5)**4); bgf=bgf*(1-neck)+neck*(.62+.10*np.sin(rr*13)+flow*.6)
t=6.0; y=np.log(np.exp(np.clip(prev*t,-60,60))+np.exp(bgf*t))/t
cl=np.clip((hf+.9)*2.2,0,1)*mask; cl=bl(cl.astype(float),2.5*k); y=y*(1-cl)+np.where(mask,np.maximum(hf,y-.02),y)*cl
y=bl(y,.9*k)
idx=np.arange(nx*nz).reshape(nz,nx); f=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
me=bpy.data.meshes.new('film'); v=np.stack([X,-y,Z],-1).reshape(-1,3); me.from_pydata(v.tolist(),[],f.tolist()); o=link(bpy.data.objects.new('film',me)); smooth(o)
hg=mat('mercury',(.80,.84,.90),.035,1); setmat(o,hg)
# droplets: tension-stretched, hanging between lens and face
camera((.0,-7.4,.1),(0,0,.1),60)
for i in range(70):
    d=rnd.uniform(1.3,6.2); a=i*2.399; e=rnd.uniform(.70,1.1); p=atlens(math.cos(a)*e,math.sin(a)*e,d); r=rnd.choice([.008,.012,.02,.034])*rnd.uniform(.7,1.3)*(.4+d*.62)
    sp=sphere(r,p,hg,5,(1,rnd.uniform(1,1.5),rnd.uniform(.85,1.1))); vv=verts(sp); n=np.array([1+.16*noise.noise(Vector(q)*(1.1/r)+Vector((i,0,0))) for q in vv]); setverts(sp,vv*n[:,None])
# studio: black room, hard strips -> reflections do all the drawing
def strip(loc,tgt,w,hh,c,p): 
    e=emis('s',c,p); bpy.ops.mesh.primitive_plane_add(size=1,location=loc); o=bpy.context.object; o.scale=(w,hh,1); o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('Z','Y').to_euler(); setmat(o,e); o.visible_camera=False; return o
strip((-6,-4.5,2.5),(0,0,0),1.1,9,(.8,.9,1),9); strip((-3.4,-8,5.5),(0,0,0),4.5,.5,(.8,.9,1),8); strip((6.2,-3,0),(0,0,0),.7,10,(.02,.16,1),16); strip((4.4,-6.5,-3.5),(0,0,0),.25,6,(.04,.2,1),12)
strip((0,-7,-6.5),(0,0,0),5,.35,(1,.03,.01),10); strip((1.6,-10,7.5),(0,0,0),.25,5,(.9,.95,1),10)
for i in range(7): strip((-8+i*2.6,-11,9.5),(0,0,0),.12,7,(.5,.7,1),6)
camera((.0,-7.4,.1),(0,0,.1),60)
render('mercury',exposure=.1,bloom=.05,thr=1.3,look='AgX - High Contrast',sat=1.1,near=2.0,far=13)
