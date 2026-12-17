"""The lamplighter's curse. Run with Blender's bpy from the project root."""
from metalwork import Part, node, bpy, Path, sin, cos, pi, tau, brass, old, black, rng

ink,night,blue,slate=0x09091a,0x17162c,0x283358,0x575889
ivory,seal,copper=0xffdfac,0x16cebb,0xbd532b
root=node("Jackal")
back=node("Withers",root,(0,1.33,0))
head=node("Crown",back,(0,.26,.97))
jaw=node("Bite",head,(0,-.119,.124))

def section(p,c,sections,n=14):
    """Cross sections perpendicular to the long axis of the animal."""
    start=len(p.verts)
    for z,y,w,h in sections:
        for i in range(n):
            a=i*tau/n
            p.v((sin(a)*w,y+cos(a)*h,z),c,(.66+.37*cos(a))*rng.uniform(.76,1.36))
    p.skin(start,n,len(sections))

p=Part(back)
section(p,night,[(-1.23,.029,.15,.16),(-.91,.029,.416,.427),(-.58,.07,.367,.362),
    (-.24,.06,.299,.321),(.237,.036,.46,.531),(.58,.054,.507,.642),(.85,.075,.428,.6),(1.08,.17,.32,.38)],22)
# Layered hackles broaden the crest of the neck, tapering towards the waist.
for i in range(7):
    z=.96-i*.195
    for j in range(9):
        a=(j-4)*.464
        x,y=sin(a),cos(a)
        r=.524-i*.024
        p.pipe([night,blue,ink,night][(i*7+j)%4],[(x*r*.59,.16+y*r*.61,z+.072),
          (x*r,.13+y*r,z),(x*(r+.114),.174+y*(r+.11),z-.176),
          (x*(r+.19),.208+y*(r+.193),z-.47-rng.random()*.18)],[.129,.167,.125,.004],6)
for i in range(6):
    z=.86-i*.24
    p.pipe(slate if i%2 else old,[(0,.603-i*.037,z),(0,.83-i*.046,z-.167),(0,1.076-i*.071,z-.43)],[.13,.077,.004],6)
# Pierced breastplate and antique lantern.
for s in [-1,1]:
    for j in range(3):
        p.pipe(brass if j==1 else old,[(s*.496,.302,.832),(s*.49,-.056,.916),
           (s*.292,-.31+.072*j,1.05),(0,-.415+.066*j,1.142)],.022)
    for j in range(5):
        p.pipe(blue if j%2 else ink,[(s*.286,.15,.862),(s*(.246+.07*j),-.16,.906),
           (s*(.22+j*.093),-.68+j*.087,.889-j*.05)],[.123,.107,.006])
p.ring(brass,0,-.31,1.15,.111,.132,.021)
p.band(old,0,-.465,1.17,.164,.092,.158,8)
p.band(seal,0,-.618,1.17,.153,.236,.149,8)
p.band(brass,0,-.762,1.17,.157,.057,.158,8)
for j in range(8):
    a=j*pi/4
    p.pipe(brass,[(sin(a)*.139,-.475,1.17+cos(a)*.139),
      (sin(a+.31)*.175,-.601,1.17+cos(a+.31)*.175),
      (sin(a)*.125,-.749,1.17+cos(a)*.125)],.014,5)
p.finish()

p=Part(head)
section(p,night,[(-.34,.12,.259,.29),(-.14,.089,.42,.434),(.14,.096,.39,.409),
    (.35,.02,.324,.291),(.47,-.063,.212,.163),(.718,-.123,.168,.114)],20)
section(p,black,[(.654,-.066,.169,.113),(.751,-.064,.165,.101),(.814,-.071,.085,.058)],10)
for s in [-1,1]:
    # Tall, split ears, gold ear cuffs and recurved ibex horns.
    for c,off,w in [(blue,-.087,.148),(copper,.025,.082)]:
        p.pipe(c,[(s*.232,.28,off),(s*.398,.502,off-.05),(s*.549,.738,off-.148),(s*.66,.93,off-.32)],[w,w*1.11,w*.53,.003],6)
    p.ring(brass,s*.484,.491,.004,.088,.147,.017,12,.36*s)
    for j in range(4):
        p.pipe(blue if j%2 else night,[(s*.273,.17-j*.066,.192),(s*.431,.077-j*.077,.138),
           (s*(.735-.068*j),.184-.183*j,-.099)],[.117,.111,.004],6)
    p.pipe(old,[(s*.276,.272,.249),(s*.43,.444,.337),(s*.508,.666,.257),
      (s*.46,.796,.09),(s*.374,.864,-.204)],[.138,.112,.086,.046,.003],9)
    for k in range(3):
        p.band(brass,s*(.391+.041*k),.411+.083*k,.321-.017*k,.136-.013*k,.022,.128-.011*k,9)
    # Eye sockets, brows, inlay around the muzzle.
    p.pipe(black,[(s*.071,.073,.475),(s*.201,.095,.433),(s*.342,.161,.327)],[.022,.107,.029],7)
    p.pipe(brass,[(s*.02,.067,.5),(s*.154,.156,.466),(s*.342,.229,.314),(s*.439,.277,.09)],[.011,.024,.028,.005])
    p.pipe(copper,[(s*.072,.04,.481),(s*.181,-.063,.422),(s*.146,-.102,.685)],.013)
    for j in range(3):
        p.pipe(ivory,[(s*.16,-.16,.625-.101*j),(s*.148,-.265,.653-.104*j),
          (s*.128,-.439+.052*j,.591-.093*j)],[.052,.034,.003])
    p.pipe(slate,[(s*.193,.044,.399),(s*.326,-.115,.312),(s*.302,-.455,.142)],[.061,.104,.004])
p.star(0,.259,.409,.119)
p.band(seal,0,.259,.423,.048,.086,.048,6)
p.finish()
p=Part(jaw)
section(p,night,[(0,-.008,.191,.143),(.212,-.089,.17,.093),(.56,-.097,.147,.064)])
section(p,copper,[(.11,-.021,.131,.033),(.477,-.032,.101,.022)])
for s in [-1,1]:
    p.pipe(ivory,[(s*.125,-.103,.499),(s*.144,.044,.543)],[.043,.002])
p.finish()


for s,label in [(-1,"L"),(1,"R")]:
    for front,key in [(True,"Front"),(False,"Rear")]:
        tag=key+label
        hip=node("Haunch"+tag,back,(s*(.413 if front else .337),.021 if front else -.012,.633 if front else -.819))
        knee=node("Hock"+tag,hip,(0,-.63,0))
        foot=node("Paw"+tag,knee,(0,-.695,0))
        p=Part(hip)
        p.shell(blue if front else night,[(-.731,.115,.132),(-.501,.174,.206),(-.179,.259,.317),(.108,.233,.283),(.292,.15,.14)],13,.08)
        for j in range(4):
            p.pipe(slate if not j else night,[(s*.138,.233-j*.123,.061),
              (s*.243,.124-j*.116,-.087),(s*.328,-.064-j*.147,-.327)],[.116,.104,.005])
        p.band(brass if front else old,0,-.438,0,.205,.04,.234)
        p.finish()
        p=Part(knee)
        p.shell(ink,[(-.742,.11,.119),(-.65,.097,.095),(-.452,.079,.079),(-.111,.14,.143),(.1,.101,.105)],12,.12)
        for y in [-.489,-.551,-.597]:
            p.band(brass if y!=-.551 else copper,0,y,0,.126,.032,.126,10)
        p.pipe(blue,[(0,-.035,.105),(0,-.106,.139),(0,-.363,.104)],[.092,.088,.005])
        p.finish()
        p=Part(foot)
        p.band(night,0,-.044,.044,.154,.155,.192)
        for j in range(-1,2):
            p.band(blue,.102*j,-.068,.196-.033*abs(j),.074,.145,.108,8)
            p.pipe(ivory,[(.102*j,-.062,.25),(.11*j,-.075,.302),(.117*j,-.123,.377-.052*abs(j))],[.038,.028,.002],5)
        p.finish()

tail=back
for j in range(5):
    tail=node("Plume"+str(j),tail,(0,.129,-1.049) if not j else (0,0,-.356))
    p=Part(tail)
    r=[.147,.132,.206,.229,.124][j]
    section(p,night,[(.106,0,r*.76,r*.87),(-.146,0,r,r),(-.419,0,r*.67,r*.67)])
    for k in range(5):
        a=k*tau/5
        p.pipe(blue if k%2 else ink,[(0,0,0),(r*sin(a),r*cos(a),-.174),
          (r*sin(a)*1.17,r*cos(a)*1.17+.11,-.563)],[.086,.096,.004],6)
    if j==1:p.ring(brass,0,0,-.123,.156,.163,.029)
    p.finish()
out=Path("public/dar-night/hunter.glb").resolve()
bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_yup=True,export_texcoords=False,export_animations=False,export_vertex_color="ACTIVE")
print(out.stat().st_size,'bytes',sum(len(m.loop_triangles) for m in bpy.data.meshes),'triangles')
