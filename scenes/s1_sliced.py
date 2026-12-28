import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); rnd=random.Random(7)
BL=(.02,.16,1.0)
h=head('sculpting'); h.rotation_euler=(0,0,math.radians(17)); h=bake(h); center(h,3.7); solid(h,.007 if FINAL else .014)
porc=mat('porcelain',(.62,.63,.66),.22,coat=.6,sss=.08,sssr=(.6,.7,1)); bump(porc,60,.02,3,.004)
cut=emis('cut',(.0015,.032,1),3.2)
# tilted slabs, each slid sideways
tilt=Euler((math.radians(3),math.radians(-9),0)).to_matrix(); n=tilt@Vector((0,0,1)); ax=(tilt@Vector((1,0,0)))
cuts=[-3,-.80,-.30,.02,.34,.60,.86,1.12,1.38,3]
off =[0,.07,-.10,.16,-.13,.24,-.20,.13,-.05]
gap =.062
for i in range(9):
    lo,hi=cuts[i],cuts[i+1]; o=bpy.data.objects.new('sl%d'%i,h.data.copy()); link(o)
    bx=box((9,9,hi-lo),tuple(n*((lo+hi)/2)),tilt.to_euler()); m=o.modifiers.new('b','BOOLEAN'); m.operation='INTERSECT'; m.object=bx; m.solver='MANIFOLD'
    active(o); bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(bx)
    setmat(o,porc,cut); me=o.data; k=len(me.polygons); nr=np.empty(k*3); ce=np.empty(k*3); me.polygons.foreach_get('normal',nr); me.polygons.foreach_get('center',ce)
    nr=nr.reshape(-1,3)@np.array(n); c=ce.reshape(-1,3)@np.array(n); cap=(np.abs(nr)>.995)&((np.abs(c-lo)<1e-3)|(np.abs(c-hi)<1e-3)); 
    me.polygons.foreach_set('material_index',cap.astype(np.int32)); me.polygons.foreach_set('use_smooth',~cap); me.update()
    o.location=Vector(ax)*off[i]+n*((i-4)*gap)+Vector((0,(-.10 if i%3==1 else .06),0))
bpy.data.objects.remove(h)
dark=mat('dark',(.012,.013,.016),.28,coat=.3); con=concrete()
# hall: pillars, floor, ribbed ceiling, back ring
for i in range(9):
    y=1.5+i*3.4
    for sx in (-1,1): box((1.1,1.2,16),(sx*(4.3),y,2),(0,0,0),con,.03); box((.03,.05,16),(sx*3.72,y-.4,2),m=emis('l%d%d'%(i,sx),(.02,.13,1),1.6 if i%2 else 0.0))
    box((9,.5,1.1),(0,y,7.2),m=con)
fl=mat('floor',(.02,.022,.027),.07); bump(fl,1.3,.06,6,.04,.05); box((60,80,.1),(0,20,-2.55),m=fl)
torus(3.1,.045,(0,12,.75),(math.pi/2,0,0),emis('ring',(.6,.8,1),7)); torus(3.6,.012,(0,12.2,.75),(math.pi/2,0,0),emis('ring2',(.02,.12,1),6))
torus(1.55,.02,(0,22,.55),(math.pi/2,0,0),emis('ring3',(1,.03,.01),7))
box((60,.2,40),(0,34,5),m=con)
# fragments blown towards the lens
raw=mat('raw',(.75,.73,.70),.85)
camera((.12,-7.2,.42),(0.02,0,.52),70,math.radians(-2))
for i in range(44):
    d=rnd.uniform(1.5,5.6); a=i*2.399+rnd.uniform(-.3,.3); e=rnd.uniform(.80,1.12); u,w=math.cos(a)*e*1.02,math.sin(a)*e
    fragment((rnd.uniform(.022,.055)+(.05 if i%6==0 else 0))*(.6+d*.42),atlens(u,w,d),porc,i+3,th=.05,edge=raw)
area((-4.5,-4,4.5),(0,0,.3),1.1,430,(.9,.95,1)); area((4.6,-.5,1.2),(0,0,0),1.0,130,(.08,.25,1),4); area((-2.6,3.2,2.8),(0,0,.4),1.2,260,(.55,.75,1),3); area((1.5,-5.2,-1.6),(0,0,-.3),1.0,14,(1,.10,.04))
render('sliced',exposure=0,bloom=.055,thr=1.2,haze=((.018,.06,.12),9,34,.8),look='AgX - High Contrast',sat=1.15,near=2.8,far=36)
