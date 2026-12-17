"""The wax guardian, authored in metres, Y up and +Z forward after export."""
from metalwork import Part, node, bpy, Path, sin, cos, pi, tau, brass, old, black, rng
wax,bone,soot,ruby,glint=0xffd697,0xefaa64,0x1b111c,0x941728,0xffdb7a
root=node("Votive")
chest=node("Ribs",root,(0,1.43,0))
head=node("Effigy",chest,(0,.82,.078))

def candle(p,x,y,z,h,r):
    p.shell(wax,[(y,r*.9,r*.9,z,x),(y+.084,r,r,z,x),(y+h-.06,r*.94,r,z,x),(y+h,r,r,z,x)],10,.04)
    p.band(brass,x,y,z,r*1.28,.061,r*1.28)
    for i in range(5):
        a=i*tau/5
        px,pz=x+sin(a)*r,z+cos(a)*r
        p.pipe(wax,[(px,y+h,pz),(px,y+h-.051,pz),(px,y+h-rng.uniform(.1,h*.91),pz)],[r*.29,r*.32,.009],5)
    p.pipe(black,[(x,y+h-.045,z),(x+.014,y+h+.081,z)],[.016,.008],5)

# Pooled wax flares into twisted, trailing scallops.
p=Part(node("Melt",chest))
p.shell(soot,[(-1.39,.64,.59),(-1.26,.528,.513),(-.73,.276,.259),(-.51,.303,.237),(-.11,.179,.213),(.04,.159,.15)],19,.105)
for i in range(18):
    a=tau*i/18
    depth=1.37-rng.uniform(0,.29)
    path=[]
    for j,r in enumerate([.18,.276,.233,.362,.579,.76]):
        b=a-.82+j*.284
        path.append((sin(b)*r,-.2-(depth-.2)*j/5,cos(b)*r))
    p.pipe([bone,old,ruby,soot,soot,wax][i%6],path,[.067,.116,.106,.131,.128,.007],6)
for j in range(3):p.band(brass if j!=1 else ruby,0,-.244+j*.066,0,.292,.061,.26,16)
p.star(0,-.19,.283,.133)
p.finish()

p=Part(chest)
p.shell(black,[(-.33,.145,.14),(.036,.198,.167),(.437,.304,.206),(.565,.158,.143),(.824,.066,.071)])
for s in [-1,1]:
    for j in range(6):
        w=.204+.043*j
        y=j*.096
        p.pipe(wax if j%2 else bone,[(s*.04,y+.094,-.16),(s*w,y+.054,-.116),(s*w,y,.082),(s*w*.67,y-.024,.213),(s*.038,y+.022,.243)],[.043,.038,.035,.034,.022],7)
    p.pipe(brass,[(s*.044,.57,.047),(s*.47,.46,0),(s*.671,.579,0)],.044)
    # Wrought branches curling up into a pair of candelabra.
    for i in range(3):
        x=s*(.56+i*.29)
        y=.95-i*.16
        p.pipe(old,[(s*.194,.33,-.164),(s*.42,.392,-.26),(x,y-.244,-.336),(x,y,-.308)],[.07,.049,.035,.031])
        p.ring(brass,x,y-.167,-.29,.1,.102,.018,12)
        p.band(brass,x,y,-.308,.148,.039,.148)
        candle(p,x,y,-.308,.37,.081)
p.pipe(brass,[(0,-.21,.206),(0,.167,.249),(0,.539,.249)],[.041,.025,.033])
p.ring(old,0,.259,.274,.159,.183,.023)
p.star(0,.264,.3,.133)
p.finish()

p=Part(head)
p.shell(wax,[(-.287,.074,.083,.078),(-.235,.138,.1,.098),(-.128,.151,.165,.062),(-.041,.23,.211,.041),(.128,.228,.226,.029),(.256,.18,.186),(.294,.127,.131)],16,.043)
p.pipe(black,[(0,-.021,.237),(0,-.101,.248)],[.013,.042],6)
p.band(soot,0,-.172,.214,.137,.067,.04)
for i in range(-3,4):
    p.band(bone,i*.034,-.174,.253-abs(i)*.006,.014,.043+rng.random()*.038,.022,5)
for s in [-1,1]:
    p.band(black,s*.112,.023,.222,.09,.123,.051,8)
    p.pipe(brass,[(s*.02,.087,.258),(s*.142,.135,.251),(s*.234,.164,.122)],[.018,.024,.01])
    p.ring(brass,s*.231,-.109,.043,.076,.116,.015)
    p.band(ruby,s*.231,-.251,.043,.027,.089,.028,6)
    for i in range(3):
        x=s*(.182+i*.042)
        p.pipe(wax,[(x,.221,.062-i*.084),(x,-.105,.076-i*.076),(x*1.18,-.221-.107*i,.036-i*.147)],[.061,.046,.005])
p.band(brass,0,.218,0,.257,.068,.258,16)
p.star(0,.188,.26,.078)
candle(p,0,.246,0,.398,.176)
p.finish()

for s,k in [(-1,"L"),(1,"R")]:
    arm=node("Taper"+k,chest,(s*.47,.481,0))
    palm=node("Brazier"+k,arm,(0,-.506,0))
    p=Part(arm)
    p.shell(soot,[(-.551,.084,.082),(-.281,.067,.071),(-.129,.137,.117),(.088,.125,.121)])
    for j in range(3):
        p.band(brass if j!=1 else ruby,0,-.153+j*.088,0,.15,.084,.15,9)
    for j in range(5):
        p.pipe(wax if j%2 else old,[(s*.106,.052,.097-.05*j),(s*.176,-.099,.116-.053*j),
            (s*.231,-.311-.086*j,.102-.07*j)],[.032,.044,.005],6)
    p.finish()
    p=Part(palm)
    for j in [-1,1]:p.pipe(bone,[(j*.034,.036,0),(j*.064,-.229,.005),(j*.024,-.436,0)],.035,6)
    p.band(brass,0,-.36,0,.105,.116,.101)
    p.band(soot,0,-.481,0,.121,.152,.065)
    for j in range(-2,3):
        p.pipe(wax,[(.042*j,-.492,.018),(.06*j,-.616,.078),(.087*j,-.727+abs(j)*.046,.176)],[.024,.019,.003])
    p.finish()

out=Path("public/dar-night/pyre.glb").resolve()
bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_yup=True,export_texcoords=False,export_animations=False,export_vertex_color="ACTIVE")
print(out.stat().st_size,"bytes",sum(len(m.loop_triangles) for m in bpy.data.meshes),"triangles")
