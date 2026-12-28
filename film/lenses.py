# Animated diagram of the four lenses. Positions follow the renderer: shift = x * (d_pivot - d).
import base64,sys
app,out=sys.argv[1:3]; f=lambda w:base64.b64encode(open(f'{app}/node_modules/@fontsource/tomorrow/files/tomorrow-latin-{w}-normal.woff2','rb').read()).decode()
P=[0,1,2,3,2,1]; W,H=1600,760; css=[]; o=[]
def frames(name,vals,prop): # hold each of six steps
    k=''.join(f'{i*100/6:.3f}%,{(i+1)*100/6-.01:.3f}%{{{prop(v)}}}' for i,v in enumerate(vals)); css.append(f'@keyframes {name}{{{k}}}.{name}{{animation:{name} 1.5s linear infinite}}')
lx=[250+i*110 for i in range(4)]; ly=640; cx=415; near,piv,far=470,330,130
for i in range(4): frames(f'l{i}',[1 if p==i else .16 for p in P],lambda v:f'opacity:{v}')
o.append('<g fill="none" stroke="#1d3a5c">'+''.join(f'<path d="M{60} {y}H{770}"/>' for y in (near,piv,far))+'</g>')
for y,t,s in ((near,'NEAR','d = 0.9'),(piv,'STILL POINT','d = 0.5'),(far,'FAR','d = 0.1')): o.append(f'<text x="60" y="{y-14}" class="s">{t}</text><text x="770" y="{y-14}" class="s dim" text-anchor="end">{s}</text>')
o.append(f'<circle cx="{cx}" cy="{piv}" r="34" class="ln"/><path d="M{cx-14} {piv}h28M{cx} {piv-14}v28" class="ln"/><rect x="{cx-128}" y="{near-22}" width="44" height="44" fill="#d8160c"/><path d="M{cx+118} {far-34}l40 68h-80z" fill="#1f5cff"/>')
for i,x in enumerate(lx):
    k=(far-ly)/(piv-ly); ex=x+(cx-x)*k; o.append(f'<g class="l{i}"><path d="M{x} {ly-26}L{ex:.1f} {far}" stroke="#bfe0ff" stroke-width="2" fill="none"/><circle cx="{x}" cy="{ly}" r="26" fill="#f3f7fb"/></g><circle cx="{x}" cy="{ly}" r="34" class="ln"/><text x="{x}" y="{ly+76}" class="s" text-anchor="middle">{i+1}</text>')
# right: what the frame shows
fx,fy,fw,fh=960,90,560,470; g=.021; amp=4.2 # drawn larger than life so it reads at this size
o.append(f'<clipPath id="c"><rect x="{fx}" y="{fy}" width="{fw}" height="{fh}"/></clipPath><rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" fill="#04080e" stroke="#2c5a8c"/>')
for n,d in (('near',.9),('far',.1)): frames(n,[(p-1.5)*g*(.5-d)*fw*amp for p in P],lambda v:f'transform:translateX({v:.2f}px)')
mx,my=fx+fw/2,fy+fh/2
o.append('<g clip-path="url(#c)"><g class="far"><g stroke="#16365c">'+''.join(f'<path d="M{fx-60+i*40} {fy}V{fy+fh}"/>' for i in range(18))+f'</g><path d="M{mx+110} {my-150}l74 126h-148z" fill="#1f5cff"/></g>'+f'<circle cx="{mx}" cy="{my}" r="96" fill="#04080e" class="ln"/><path d="M{mx-30} {my}h60M{mx} {my-30}v60" class="ln"/><g class="near"><rect x="{mx-205}" y="{my+40}" width="118" height="118" fill="#d8160c"/></g></g>')
for i in range(4): o.append(f'<rect x="{fx+fw-86+i*22}" y="{fy-34}" width="12" height="20" fill="#f3f7fb" class="l{i}"/>')
o.append(f'<text x="{fx}" y="{fy-16}" class="s">WHAT YOU SEE</text><path d="M{fx} 612h40l8 -8h120l8 8h{fw-176}" fill="none" stroke="#9cc4ff"/><text x="{fx}" y="656" class="m">shift = x (d<tspan class="s" dy="8">still</tspan><tspan dy="-8"> - d)</tspan></text><text x="{fx}" y="700" class="s dim">THE STILL POINT HOLDS. SLOWED AND ENLARGED.</text>')
svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="Four lens positions fire in the order 1, 2, 3, 4, 3, 2. Near things swing one way, far things the other, and the still point holds."><style>@font-face{{font-family:T;font-weight:300;src:url(data:font/woff2;base64,{f(300)})}}@font-face{{font-family:T;font-weight:200;src:url(data:font/woff2;base64,{f(200)})}}text{{font-family:T,sans-serif;fill:#eaf2fb;font-weight:300}}.s{{font-size:19px;letter-spacing:.08em}}.m{{font-size:36px;font-weight:200;letter-spacing:.02em}}.dim{{opacity:.62}}.ln{{fill:none;stroke:#eaf2fb;stroke-width:1.6}}{"".join(css)}@media (prefers-reduced-motion:reduce){{*{{animation-play-state:paused!important}}}}</style><defs><radialGradient id="h" cx=".5" cy="1.15" r=".9"><stop offset="0" stop-color="#2a5a7c" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><rect width="{W}" height="{H}" fill="#020305"/><rect width="{W}" height="{H}" fill="url(#h)"/>{"".join(o)}</svg>'
open(out,'w').write(svg); print(len(svg))
