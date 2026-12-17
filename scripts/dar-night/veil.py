"""Original Sariqat Lwjouh model. Run using bpy from the project root."""
from metalwork import Part, node, bpy, Path, sin, cos, pi, tau, brass, old, black

ivory, porcelain, maroon, plum, night, silver = 0xffe8c7,0xc79a91,0xad163f,0x4c123e,0x180e29,0xc6adc9
gem=0xc641ad
root=node("Mirage")
torso=node("Bodice",root,(0,1.59,0))
head=node("Oracle",torso,(0,.725,.035))

def face(p):
    # Angular ceramic mask. Gold repairs run down from the rim.
    p.shell(ivory,[(-.286,.034,.029,.146),(-.231,.102,.081,.121),
        (-.12,.176,.121,.094),(.008,.217,.157,.091),
        (.144,.221,.156,.078),(.242,.18,.127,.061),(.312,.105,.083,.051)],20)
    p.shell(porcelain,[(-.109,.03,.027,.218),(-.062,.042,.039,.244),
        (.041,.025,.018,.231),(.12,.011,.021,.211)],8)
    for s in [-1,1]:
        p.pipe(black,[(s*.032,.017,.249),(s*.082,.021,.244),(s*.139,.045,.217),(s*.197,.091,.167)],
               [.008,.038,.032,.004],8)
        p.pipe(old,[(s*.024,.085,.245),(s*.091,.129,.224),(s*.169,.146,.177)], [.007,.018,.002])
        p.pipe(black,[(s*.125,.044,.225),(s*.134,-.029,.207),(s*.11,-.116,.197),(s*.073,-.198,.192)],[.012,.014,.006,.002])
    p.pipe(maroon,[(-.069,-.129,.208),(-.03,-.153,.216),(0,-.15,.219),(.032,-.155,.214),(.069,-.129,.208)],
        [.003,.014,.019,.014,.003])
    p.pipe(brass,[(-.114,.245,.167),(-.064,.16,.223),(-.088,.117,.224),(-.057,.063,.243)],.006,5)
    p.pipe(brass,[(.195,-.049,.147),(.143,-.066,.188),(.146,-.089,.177),(.1,-.128,.196)],.007,5)
    p.band(gem,0,.158,.229,.026,.06,.019,5)

p=Part(head)
p.shell(night,[(-.462,.296,.212,-.083),(-.22,.264,.22,-.063),(.02,.28,.245,-.04),(.29,.246,.211),(.41,.161,.136)],20,.102)
face(p)
for s in [-1,1]:
    p.pipe(brass,[(s*.207,-.134,.117),(s*.241,.047,.107),(s*.206,.24,.16),(s*.117,.226,.217),(0,.187,.247)],.018)
    p.ring(brass,s*.259,-.118,.142,.06,.103,.015,12)
    p.band(gem,s*.259,-.239,.144,.021,.068,.016,6)
    for j in range(3):
        p.pipe(plum if j==1 else black,[(s*.205,.145,.076),(s*(.217+.02*j),-.209,.117-j*.062),
            (s*(.27+.041*j),-.42,.173-j*.104),(s*(.193+.09*j),-.68,.27-j*.179)],
            [.04,.047,.037,.006])
# Pierced crown with nine tall points.
for i in range(-4,5):
    a=i*.36
    x,z=.285*sin(a),.279*cos(a)
    h=.62-.066*abs(i)
    p.pipe(brass,[(x,.235,z),(x*1.08,.32,z),(x*1.32,h,z*.86)],[.043,.052,.004],5)
    p.band(maroon,x,.307,z+.042,.022,.061,.015,5)
p.star(0,.342,.31,.069)
p.finish()

p=Part(torso)
p.shell(night,[(-.36,.344,.217),(-.112,.273,.163),(.017,.207,.145),
      (.184,.229,.169),(.36,.307,.204),(.474,.372,.17),(.54,.186,.121),(.72,.105,.093)],20,.096)
for i in range(4):
    p.band(old if i%2 else brass,0,-.049+i*.033,0,.25-.004*i,.025,.167,20)
for s in [-1,1]:
    for j in range(4):
        p.pipe(brass if j==0 else (maroon if j%2 else old),[(s*(.328-.034*j),.478,.099),
          (s*(.214-.025*j),.316+j*.024,.181),(0,.095+j*.059,.208)],.014)
    p.ring(brass,s*.341,.446,.019,.141,.125,.022,16,.39*s)
p.star(0,.02,.186,.117)
p.band(gem,0,.023,.19,.054,.093,.026,8)
p.finish()

p=Part(node("Train",torso))
# The hem breaks up into long folds, open at the front.
for i in range(-9,10):
    a=i*tau/19
    fall=1.34+.16*cos(3*a)+.09*sin(7*a)-.24*cos(a)
    def fold(d):
        x=(.27+.26*d+.115*d*d)*sin(a+d*.19)
        z=(.15+.19*d)*cos(a+d*.19)-d*d*.29
        return (x,-.057-d*fall,z)
    p.pipe((maroon if abs(i)<2 else plum if i%2 else night),[fold(v) for v in [0,.25,.41,.69,.9,1]],[.057,.105,.126,.122,.09,.005],7)
    if i%2==0:
        p.pipe(brass,[(x+.106*sin(a),y,z+.104*cos(a)) for x,y,z in [fold(v) for v in [.12,.25,.44,.69,.86]]],[.005,.013,.013,.011,.003],5)
p.finish()


for s in [-1,1]:
    side="West" if s<0 else "East"
    arm=node("Sleeve"+side,torso,(s*.35,.443,0))
    cuff=node("Palm"+side,arm,(0,-.461,0))
    p=Part(arm)
    p.shell(plum,[(-.49,.083,.084),(-.394,.118,.119),(-.167,.108,.11),(-.021,.178,.17),(.108,.098,.095)],12,.121)
    for j in range(3):
        p.band(brass if j!=1 else old,0,-.184+.061*j,0,.156,.034,.158)
    p.finish()
    p=Part(cuff)
    p.shell(night,[(-.419,.068,.065),(-.106,.104,.09),(.071,.071,.072)],12,.1)
    for j in range(4):
        p.band(brass if j%2 else porcelain,0,-.379+.037*j,0,.091,.019,.088)
    p.band(ivory,0,-.472,0,.079,.17,.042)
    for i in range(5):
        x=(i-2)*.031
        p.pipe(ivory,[(x,-.499,0),(x*1.42,-.589,.022),(x*1.93,-.719+.032*abs(i-2),.111)],[.022,.018,.003])
    p.finish()
    p=Part(node("Silk"+side,arm,(0,-.371,-.008)))
    for j in range(3):
        p.pipe([plum,night,maroon][j],[(0,0,0),(.07*s,-.355,-.102*j),(.15*s,-.745,-.23*j),(.042*s,-1.22+.164*j,-.18-.24*j)],[.047,.093,.07,.003],6)
    p.finish()

# A broken astrolabe carried on her back.
p=Part(node("Eclipse",torso,(0,.644,-.308)))
for rad in [.846,.89,1.125]:
    p.ring(brass if rad!=.89 else old,0,0,0,rad,rad,.019,56)
for j in range(24):
    a=tau*j/24
    p.pipe(brass,[(sin(a)*.85,cos(a)*.85,0),(sin(a+.09)*.983,cos(a+.09)*.983,0),(sin(a)*1.125,cos(a)*1.125,0)],.012,5)
    if j%2==0:p.band(gem,sin(a)*1.125,cos(a)*1.125,0,.041,.082,.052,6)
p.finish()
# One face is instanced by the renderer across the halo.
p=Part(node("Spoil",torso,(0,1.68,0)))
face(p)
p.finish()
out=Path("public/dar-night/veil.glb").resolve()
bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_yup=True,export_texcoords=False,export_animations=False,export_vertex_color="ACTIVE")
print(out.stat().st_size,'bytes',sum(len(m.loop_triangles) for m in bpy.data.meshes),'triangles')
