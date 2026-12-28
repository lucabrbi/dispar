import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); rnd=random.Random(4); V=Vector
h=head('sculpting'); h.rotation_euler=(math.radians(-32),math.radians(24),math.radians(38)); h=bake(h); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name!=h.name]; center(h,10.5); smooth(h)
st=mat('marble',(.46,.47,.50),.5,coat=.05); bump(st,.55,.55,14,.16,.14); bump(st,9,.35,8,.03); setmat(h,st); h.location=(.7,13,2.4)
con=concrete('c',(.075,.08,.09),.62); box((120,120,.1),(0,30,-.05),m=water(.55,.10,(.006,.009,.013),.025))
for i in range(8):
    y=4+i*5.2
    for sx in (-1,1): box((1.8,2.0,30),(sx*(7.6),y,12),(0,0,0),con,.05); box((3,1.0,1.6),(sx*8.8,y+2.6,6.5),m=con)
    box((18,1.5,2.0),(0,y,19),m=con)
box((60,.6,60),(0,46,10),m=con)
torus(5.4,.10,(0,42,10.5),(math.pi/2,0,0),emis('o',(.5,.78,1),9),256); torus(6.1,.03,(0,42,10.5),(math.pi/2,0,0),emis('o2',(.01,.1,1),12),256)
bpy.ops.mesh.primitive_circle_add(vertices=128,radius=5.3,fill_type='NGON',location=(0,43,10.5),rotation=(math.pi/2,0,0)); setmat(bpy.context.object,emis('dsc',(.22,.48,.85),1.5))
# electric crack through the stone face: one clean slice
red=mat('redcloak',(.36,.006,.004),.65); bump(red,30,.3,4,.01); cloak(1.8,(-1.12,2.7,.10),red,3,.3); stone=concrete('s',(.05,.053,.06),.5)
for i in range(9): box((1.25,.9,.2),(-.75-.1*i*.45+rnd.uniform(-.05,.05),-3.3+i*.98,.02),(0,0,rnd.uniform(-.06,.06)),stone,.02)
camera((-.15,-6.6,1.55),(.1,13,4.3),36)
nr=concrete('near',(.028,.03,.035),.5)
# near doorway edges + hanging rebar
for sx in (-1,1):
    p=atlens(sx*1.13,0,2.4); box((.55,.5,9),p,(0,0,sx*.25),nr,.02)
p=atlens(0,1.16,2.7); box((6,.5,.55),p,(0,0,0),nr,.02)
for i in range(9):
    u=rnd.choice([-1,1])*rnd.uniform(.38,.9); a=atlens(u,1.25,2.2+rnd.random()); L=rnd.uniform(.35,1.0); tube([a+V((.05*math.sin(t*5+i)*t,.05*math.cos(t*4+i)*t,-L*t)) for t in np.linspace(0,1,24)],.0065,nr)
for i in range(0):
    d=rnd.uniform(2,8); u=rnd.uniform(-1,1); shard(rnd.uniform(.015,.06)*(.6+d*.25),atlens(u,rnd.uniform(-.2,.95),d),st,i,.5)
area((-9,6,17),(.5,13,3),1.6,9500,(.9,.95,1)); area((7,26,9),(1,13,4),4,5200,(.05,.22,1)); area((3,-3,2.5),(-1,3,1),.8,60,(.7,.85,1)); area((-4,-2,1.2),(0,13,2),1.5,260,(1,.12,.05))
render('colossus',exposure=.05,bloom=.06,thr=1.1,haze=((.022,.065,.15),12,60,.85),look='AgX - High Contrast',sat=1.05,near=2.2,far=44)
