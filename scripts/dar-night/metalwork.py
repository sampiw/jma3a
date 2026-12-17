"""Common Blender mesh tools for Dar Lghoula. Import only in a fresh scene."""
from math import sin, cos, pi
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(47)
tau = pi * 2
iron, edge, brass, old, linen = 0x394355, 0x77869b, 0xe0a248, 0x89542c, 0x861f32
steel, black, green = 0x182030, 0x0e0d15, 0x22646b
material=bpy.data.materials.new("Burnished")
material.use_nodes=True
nodes=material.node_tree.nodes
shader=nodes.get("Principled BSDF")
shader.inputs['Metallic'].default_value=.31
shader.inputs['Roughness'].default_value=.42
vc=nodes.new('ShaderNodeVertexColor')
vc.layer_name="Forging"
material.node_tree.links.new(vc.outputs['Color'],shader.inputs['Base Color'])

def vec(p):
    return Vector((p[0],-p[2],p[1]))

def node(name,parent=None,xyz=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.parent=parent
    obj.location=vec(xyz)
    return obj

# Cross sections have independent depths and offsets. Vertex tints accent bevels.
class Part:
    def __init__(self,parent):
        self.parent=parent
        self.verts=[]; self.faces=[]; self.colors=[]
    def v(self,p,c,light=1):
        self.verts.append(vec(p))
        self.colors.append(tuple(min(1,((c>>s&255)/255)**2.2*light) for s in [16,8,0])+(1,))
    def skin(self,start,n,steps,loop=False,caps=True):
        for j in range(steps if loop else steps-1):
            a=start+j*n;b=start+((j+1)%steps)*n
            for k in range(n):
                h=(k+1)%n
                self.faces.append((a+k,a+h,b+h,b+k))
        if caps and not loop:
            self.faces.append(tuple(range(start+n-1,start-1,-1)))
            self.faces.append(tuple(range(start+(steps-1)*n,start+steps*n)))
    def shell(self,c,rows,n=16,facets=0,power=1):
        start=len(self.verts)
        for j,row in enumerate(rows):
            y,rx,rz=row[:3]
            z,x,l=(list(row[3:])+[0,0,0])[:3]
            for i in range(n):
                a=tau*i/n
                r=1+(facets if i%2 else 0)
                u,v=sin(a),cos(a)
                self.v((x+rx*r*u*abs(u or 1)**(power-1),y,z+rz*r*v*abs(v or 1)**(power-1)),c,
                       (l or (0.5 if j==0 else 1)) * rng.uniform(.74,1.21))
        self.skin(start,n,len(rows))
    def band(self,c,x,y,z,w,h,d,n=12,power=1):
        self.shell(c,[(y-h/2,w*.9,d*.91,z,x,.43),(y-h*.32,w,d,z,x,.77),
                      (y+h*.32,w,d,z,x,1.13),(y+h/2,w*.9,d*.91,z,x,1.53)],n,power=power)
    def pipe(self,c,path,r,n=6,loop=False):
        pts=[Vector(p) for p in path]
        start=len(self.verts)
        axis=Vector((0,0,1))
        for j,p in enumerate(pts):
            tangent=(pts[(j+1)%len(pts) if loop else min(j+1,len(pts)-1)]-pts[j-1 if j or loop else 0]).normalized()
            if abs(tangent.dot(axis))>.96: axis=Vector((1,0,0))
            normal=tangent.cross(axis).normalized()
            axis=normal.cross(tangent).normalized()
            rad=r[j] if isinstance(r,list) else r
            for i in range(n):
                a=tau*i/n
                self.v(p+(axis*cos(a)+normal*sin(a))*rad,c,.88+.38*cos(a)+rng.random()*.27)
        self.skin(start,n,len(pts),loop)
    def ring(self,c,x,y,z,w,h,r,n=16,turn=0):
        self.pipe(c,[(x+w*sin(tau*i/n)*cos(turn),y+h*cos(tau*i/n),z+w*sin(tau*i/n)*sin(turn)) for i in range(n)],r,6,True)
    def star(self,x,y,z,r):
        for j in range(2):
            self.ring(brass,x,y,z,r,r,.011,4,0) if not j else self.pipe(brass,[(x+r*sin(tau*i/4+pi/4),y+r*cos(tau*i/4+pi/4),z) for i in range(4)],.012,5,True)
    def finish(self):
        mesh=bpy.data.meshes.new(self.parent.name+'Metal')
        mesh.from_pydata(self.verts,[],self.faces)
        # Box projections in local armour space for the tileable corrosion map.
        uv=mesh.uv_layers.new(name="Hammered")
        for poly in mesh.polygons:
            axis=max(range(3),key=lambda i: abs(poly.normal[i]))
            for j in poly.loop_indices:
                v=self.verts[mesh.loops[j].vertex_index]
                uv.data[j].uv=(v[1 if axis==0 else 0]*1.67,v[1 if axis==2 else 2]*1.67)
        col=mesh.color_attributes.new(name="Forging",type='BYTE_COLOR',domain='POINT')
        for slot,color in zip(col.data,self.colors):slot.color=color
        mesh.materials.append(material)
        mesh.update()
        obj=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent=self.parent
        bpy.context.view_layer.objects.active=obj
        obj.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        for p in mesh.polygons:p.use_smooth=True
        obj.select_set(False)
