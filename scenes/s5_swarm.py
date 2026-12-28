import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); V=Vector; rs=np.random.RandomState(2)
h=head('sculpting'); h.rotation_euler=(math.radians(2),0,math.radians(34)); h=bake(h); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name!=h.name]; center(h,3.7); h.hide_render=True
me=h.data; me.calc_loop_triangles(); T=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',T); T=T.reshape(-1,3); P=verts(h); nv=np.empty(len(P)*3); me.vertices.foreach_get('normal',nv); nv=nv.reshape(-1,3)
A=P[T[:,0]];B=P[T[:,1]];Cc=P[T[:,2]]; ar=np.linalg.norm(np.cross(B-A,Cc-A),axis=1); N=620000 if FINAL else 420000
ti=rs.choice(len(T),N,p=ar/ar.sum()); r1=np.sqrt(rs.rand(N)); r2=rs.rand(N); w=np.stack([1-r1,r1*(1-r2),r1*r2],-1)
p=(P[T[ti]]*w[...,None]).sum(1); n=(nv[T[ti]]*w[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
# lighting baked per grain
L=np.array([-.75,-.45,.5]); L/=np.linalg.norm(L); L2=np.array([.95,.1,-.1]); key=np.clip(n@L,0,1); rim=np.clip(n@L2,0,1)**2; fres=(1-np.abs(n@np.array([0,-1,0])))**2.5
tone=.05+.95*key**1.35+.30*rim+.42*fres
# erosion field: the far side of the head lifts off as streams
def fbm(q,f): return np.array([noise.noise_vector(V(x)*f) for x in q])
g=rs.randint(0,N,6000); 
def field(q,f,seed):
    # smooth vector noise via sum of random plane waves (fast, divergence-free)
    r=np.random.RandomState(seed); o=np.zeros_like(q)
    for _ in range(18):
        k=r.normal(0,1,3); k/=np.linalg.norm(k); k*=f*r.uniform(.5,1.8); a=np.cross(k,r.normal(0,1,3)); a/=np.linalg.norm(a)+1e-9; o+=np.sin(q@k+r.uniform(0,6.28))[:,None]*a
    return o/4.2
e=np.clip((p[:,0]*.95+p[:,2]*.42-.10+field(p,2.2,9)[:,0]*.55)/1.6,0,1); go=(rs.rand(N)<e**.7*.96); t=np.where(go,rs.rand(N)**1.7*e*3.4,0)
q=p.copy()
for i in range(26 if FINAL else 16):
    k=26 if FINAL else 16; st=(t/k)[:,None]; q+=st*(np.array([1.0,-.38,.42])+field(q,1.15,3)*1.35+field(q,3.2,5)*.55)
tone=np.where(go,tone*.62+.28*np.exp(-t*1.1)+.04,tone); rad=np.where(go,.0042*np.exp(-t*.18)*rs.uniform(.5,1.6,N),.0050*rs.uniform(.75,1.2,N))*(1 if FINAL else 1.5)
# dust between lens and subject
M=2600; camy=-7.4; dy=rs.uniform(.9,6.0,M); u=rs.uniform(-1.1,1.1,M); vv=rs.uniform(-1.1,1.1,M); dust=np.stack([u*dy*18/62*.75,camy+dy,vv*dy*18/62+.12],-1); q=np.concatenate([q,dust]); tone=np.concatenate([tone,rs.rand(M)**3*.9+.05]); rad=np.concatenate([rad,rs.uniform(.001,.0052,M)*dy**.6])
m=bpy.data.materials.new('grain'); m.use_nodes=True; tr=m.node_tree; tr.nodes.clear(); at=tr.nodes.new('ShaderNodeAttribute'); at.attribute_name='tone'; cr=tr.nodes.new('ShaderNodeValToRGB'); el=cr.color_ramp.elements
el[0].position=0; el[0].color=(.010,.0004,.0004,1); el[1].position=1; el[1].color=(1,.74,.52,1)
for ps,c in ((.22,(.12,.003,.002,1)),(.52,(.75,.012,.006,1)),(.80,(1,.09,.03,1))): x=el.new(ps); x.color=c
em=tr.nodes.new('ShaderNodeEmission'); em.inputs[1].default_value=1.7; ou=tr.nodes.new('ShaderNodeOutputMaterial'); tr.links.new(at.outputs['Fac'],cr.inputs[0]); tr.links.new(cr.outputs[0],em.inputs[0]); tr.links.new(em.outputs[0],ou.inputs[0])
points(q,rad,m,attr=tone)
# occluding core so the far side never shows through
co=h.copy(); co.data=h.data.copy(); link(co); co.hide_render=False; vv=verts(co); ed=np.clip((vv[:,0]*.95+vv[:,2]*.42-.10+field(vv,2.2,9)[:,0]*.55)/1.6,0,1); setverts(co,vv-nv*(.03+.5*ed[:,None])); setmat(co,emis('core',(.0015,.0002,.0002),1))
# measuring volume behind: bone wire planes and circles
bone=emis('bone',(.85,.72,.60),.55); dim=emis('dim',(.60,.05,.03),.5)
for j in range(4):
    y=3.0+j*3.4; k=30
    for i in range(k+1):
        for ax in (0,1):
            pts=[]
            for tt in np.linspace(-1,1,70):
                X,Z=((i/k*2-1)*6.4,tt*8.4) if ax else (tt*6.4,(i/k*2-1)*8.4); pts.append((X,y+.75*noise.noise(V((X*.34,Z*.34,j*2.1)))*2,Z))
            tube(pts,.0045+.0018*j,bone if j<2 else dim,2)
for r,y,mm in ((2.55,1.6,bone),(2.68,1.6,bone),(4.4,6,dim)): torus(r,.006,(0,y,.12),(math.pi/2,0,0),mm,256,6)
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.0012,.0011,.0014,1)
camera((.42,-7.6,.12),(.42,0,.12),60)
render('swarm',exposure=.15,bloom=.05,thr=.9,look='AgX - High Contrast',sat=1.12,near=1.6,far=17)
