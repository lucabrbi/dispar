import sys,struct
p=sys.argv[1]; g=open(p+'_export.gif','rb').read(); w,h=struct.unpack('<HH',g[6:10]); d=[]; i=0
while True:
    i=g.find(b'\x21\xf9\x04',i)
    if i<0: break
    d.append(struct.unpack('<H',g[i+4:i+6])[0]); i+=8
print('GIF',w,h,'delays cs',d,'loops',b'NETSCAPE2.0' in g)
b=open(p+'_export.ply','rb').read(); k=b.index(b'end_header\n')+11; n=int(b[:k].split(b'element vertex ')[1].split(b'\n')[0]); print('PLY',n,'size ok',len(b)-k==n*68); print('PLY first',[round(x,3) for x in struct.unpack('<17f',b[k:k+68])])
