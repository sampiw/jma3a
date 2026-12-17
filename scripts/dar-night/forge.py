"""Build Moul Sslasel's articulated armour. Python 3.13 / bpy 5.1.
Run from the project root. Metres, Y up, +Z towards the camera in glTF.
Rigid articulation keeps all the hammered relief and avoids skinning on mobile.
"""
from metalwork import Part, node, bpy, Path, sin, cos, pi, tau, iron, steel, brass, old, edge, black, linen, green, rng

root=node("Prisoner")
pelvis=node("Belt",root,(0,1.22,0))
chest=node("Anvil",pelvis,(0,.19,0))
head=node("Visor",chest,(0,1.01,.25))
p=Part(pelvis)
p.shell(black,[(-.4,.51,.32),(-.2,.55,.36),(.2,.38,.29)])
for i in range(16):
    a=i*tau/16
    length=.39+.17*cos(3*a)**2+.13*cos(a)**4
    def fold(d): return (sin(a)*d,-length,.74*d*cos(a))
    p.pipe(linen if i%3 else 0x581626,[(sin(a)*.4,.02,cos(a)*.27),
        (sin(a)*.49,-.23,cos(a)*.36),fold(.57)],[.1,.124,.098],6)
for j in range(3):
    p.band(iron,0,-.24+j*.115,0,.61-.032*j,.133,.447-j*.024,20)
    p.band(old,0,-.285+j*.115,0,.615-.032*j,.033,.45-j*.024,20)
p.band(black,0,.078,0,.525,.18,.401,20)
for i in range(12):
    a=tau*i/12
    p.band(brass,sin(a)*.52,.07,cos(a)*.39,.047,.089,.045,6)
# Torn crimson sash hanging below the belt, embossed edges and studs.
for i in range(-2,3):
    x=i*.081
    lo=-.68+.046*abs(i)+rng.uniform(-.1,.04)
    p.shell(linen if abs(i)<2 else old,[(lo,.025,.013,.428,x*1.19),(lo+.12,.052,.021,.483,x*1.1),(-.19,.053,.018,.452,x),(.012,.05,.016,.413,x)],6)
    p.band(brass,x,-.201,.48,.017,.027,.019,6)
p.star(0,-.384,.53,.129)
p.star(0,.03,.474,.158)
p.finish()
p=Part(chest)
p.shell(black,[(-.1,.423,.31),(.27,.499,.35),(.68,.81,.432),(.99,.47,.27)])
for k in range(4):
    y=.018+k*.124
    w=.481+.051*k
    p.band(iron,0,y,0,w,.156,.358+k*.029,16)
    p.band(edge,0,y-.057,0,w,.023,.36+k*.029,16)
p.shell(steel,[(.32,.52,.36),(.42,.653,.46),(.72,.87,.556),(.89,.84,.52),(1.04,.575,.32),(1.08,.41,.28)],24,.037)
for s in [-1,1]:
    for j in range(3):
        dy=.128*j
        p.pipe(brass if j==2 else edge,[(s*.725,.65+dy,.26),(s*.55,.528+dy,.392),(s*.28,.433+dy,.489),(0,.332+dy,.515)],.028 if j==2 else .018)
    for k in range(7):
        a=k/6
        p.ring(old if k%2 else brass,s*(.05+.62*a),.399+.54*a,.578-.27*a*a,.059,.086,.022,10,k%2*1.15)
p.band(old,0,.997,0,.61,.105,.46,20)
p.band(iron,0,1.095,-.029,.584,.158,.431,22)
p.band(brass,0,1.17,-.029,.606,.062,.442,22)
p.band(black,0,1.2,-.029,.572,.035,.408,22)
p.ring(black,0,.64,.579,.244,.241,.06)
p.ring(brass,0,.64,.61,.223,.222,.031)
p.star(0,.64,.63,.203)
p.finish()

p=Part(head)
p.shell(black,[(-.17,.13,.17,.135),(.015,.258,.24,.14),(.28,.254,.23,.14),(.42,.15,.174,.14)],16)
p.shell(iron,[(.217,.298,.32,.117),(.274,.302,.33,.117),(.326,.286,.32,.117),(.43,.211,.26,.117),(.529,.06,.095,.117)],24,.085)
for y in [-.134,-.081,.264,.315]:
    w=.253 if y<0 else .314
    p.band(brass if y in [-.081,.264] else edge,0,y,.133,w,.053,w+.026,20)
# Prison bars wrap the mask. A broken padlock swings from the chin.
for i in range(-4,5):
    a=i*.32
    p.pipe(brass if i==0 else iron,[(.245*sin(a),-.121,.132+.27*cos(a)),
      (.266*sin(a),.05,.132+.318*cos(a)),(.295*sin(a),.27,.132+.34*cos(a))],.024 if i else .036)
for s in [-1,1]:
    p.pipe(brass,[(0,.152,.492),(s*.157,.195,.43),(s*.285,.26,.276)],.033)
    p.ring(brass,s*.295,.028,.117,.095,.124,.021,12,1.3)
p.ring(brass,0,-.18,.43,.092,.113,.026)
p.finish()
for s,side in [(-1,"Left"),(1,"Right")]:
    shoulder=node("Shoulder"+side,chest,(s*.792,.757,-.012))
    elbow=node("Cuff"+side,shoulder,(s*.095,-.622,0))
    hand=node("Fist"+side,elbow,(0,-.612,0))
    hip=node("Thigh"+side,pelvis,(s*.285,0,0))
    knee=node("Shin"+side,hip,(0,-.548,0))
    ankle=node("Foot"+side,knee,(0,-.527,0))
    p=Part(shoulder)
    p.shell(black,[(-.7,.153,.144,0,s*.09),(-.535,.21,.228,0,s*.067),(-.26,.268,.276),(.11,.214,.191)])
    for j in range(3):p.band(iron,s*.063,-.492+j*.102,0,.24,.108,.249)
    p.band(brass,s*.08,-.513,0,.246,.036,.261)
    # Different shoulders. One is a huge shackle, one a spiked armour stack.
    w=.428 if s>0 else .352
    for j in range(3):
        h=j*.144-.182; x=s*(.05-.024*j)
        p.shell(iron if j!=1 else steel,[(h,w,.432,0,x),(h+.062,w,.439,0,x),(h+.19,w-.055,.395,0,x),(h+.274,w-.178,.26,0,x)],16,.058)
        p.band(brass if j!=1 else edge,x,h+.022,0,w+.02,.048,.461,16)
    if s>0:
        p.ring(old,.055,.345,-.042,.341,.413,.081,20,.34)
        for j in range(-3,4):
            a=.34*j
            p.band(brass,.055+.338*sin(a),.345+.411*cos(a),.035+.109*sin(a),.038,.077,.038,6)
    else:
        for j in range(4):
            u=j/3
            p.pipe(brass if j==1 else edge,[(-.03-.26*u,.22,.045),(-.12-.32*u,.491-u*.066,.018),(-.26-.417*u,.803-u*.293,-.098)],[.109,.079,.009],8)
    for j in range(-2,3):
        p.band(brass,j*.131,-.054,.445-.021*j*j,.045,.056,.045,6)
    p.finish()
    p=Part(elbow)
    p.shell(black,[(-.64,.185,.182),(-.34,.209,.218),(-.116,.214,.205),(.152,.166,.168)])
    p.shell(steel,[(-.55,.235,.223),(-.395,.272,.27),(-.13,.33,.306),(-.038,.315,.29)],16,.121)
    for y,d in [(-.549,.273),(-.39,.298),(-.108,.354),(-.029,.345)]:
        p.band(brass if y<-.518 or y>-.05 else edge,0,y,0,d,.066,d,16)
    for j in range(8):
        a=j*pi/4
        p.band(brass,.317*sin(a),-.185,.317*cos(a),.043,.082,.043,6)
    p.ring(brass,s*.299,-.425,0,.129,.161,.038,12,pi/2)
    for j in range(-1,2):
        a=j*.57
        p.pipe(old,[(.27*sin(a),-.49,.269*cos(a)),(.32*sin(a),-.285,.314*cos(a)),(.335*sin(a),-.125,.343*cos(a))],.022)
    p.star(0,-.283,.327,.096)
    p.finish()
    p=Part(hand)
    p.band(black,0,-.057,.026,.193,.282,.187)
    for i in range(4):
        x=(i-1.5)*.093
        p.pipe(iron,[(x,.036,.101),(x,-.125,.176),(x,-.217,.106),(x,-.193,.008)],[.064,.06,.05,.048])
        p.band(old,x,-.118,.197,.046,.077,.038,6)
    p.pipe(edge,[(-s*.155,-.01,.114),(-s*.177,-.119,.157),(-s*.088,-.147,.19)],[.079,.065,.045])
    p.finish()
    p=Part(hip)
    p.shell(steel,[(-.616,.15,.147),(-.415,.218,.212),(-.209,.248,.263),(0,.235,.231)])
    p.band(old,0,-.442,0,.214,.073,.224)
    p.finish()
    p=Part(knee)
    p.shell(iron,[(-.55,.15,.141),(-.383,.175,.164),(-.175,.207,.198),(.079,.207,.219)],12,.081)
    p.band(steel,0,-.016,.171,.18,.271,.103,8)
    p.band(brass,0,-.062,.193,.176,.032,.114)
    for j in range(3):p.band(old if j%2 else edge,0,-.42+j*.102,0,.217+j*.014,.084,.197+j*.02,12)
    p.finish()
    p=Part(ankle)
    p.band(black,0,-.087,.077,.211,.104,.332,12,.75)
    p.shell(steel,[(-.071,.21,.34,.08),(.0,.211,.328,.074),(.072,.19,.258,.042),(.146,.155,.138)],12,power=.76)
    p.band(old,0,-.057,.071,.218,.035,.35,12,.74)
    p.finish()

out=Path("public/dar-night/jailer.glb").resolve()
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_texcoords=True,export_animations=False,export_vertex_color='ACTIVE')
print(out, out.stat().st_size, 'bytes', sum(len(m.loop_triangles) for m in bpy.data.meshes), 'triangles')
