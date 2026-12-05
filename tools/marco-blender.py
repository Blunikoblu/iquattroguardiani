"""Generate the segmented Marco prototype. Run with blender -b -t 2 -P tools/marco-blender.py."""
import math
from pathlib import Path
import random

import bpy
from mathutils import Vector

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system = "METRIC"
ROOT = Path(__file__).resolve().parents[1]
parts = {}

def v(x, y, z):
    return Vector((x, -z, y))

def material(name, color, roughness=.8, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    channels = [((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 3294.6
                for c in ((color >> 16) & 255, (color >> 8) & 255, color & 255)]
    m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*channels, 1)
    m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = roughness
    m.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value = metal
    return m

skin = material('Pelle', 0xDFA182, .66)
ear = material('Orecchie e labbra', 0xB97562)
freckle = material('Lentiggini', 0x9E6149)
white = material('Bianco degli occhi', 0xF5DFCC, .39)
iris = material('Iride castana', 0x673D24, .32)
black = material('Pupille', 0x241914, .28)
hair = [material('Castano ' + str(i), c, .53) for i,c in enumerate([0x362018,0x563222,0x774832,0x8D5D39])]
blue = material('Felpa blu cobalto', 0x244D94)
blue_dark = material('Bordi blu', 0x193568)
blue_light = material('Cuciture blu', 0x3866A4)
shirt = material('Maglietta', 0x777F83)
leather = material('Cuioio dello zaino', 0x593B2C, .64)
leather_edge = material('Bordo del cuoio', 0x9A7552)
brass = material('Fibbie', 0xAA8C60, .46, .55)
laces = material('Cordini', 0xCBC1AD)
pants = material('Tessuto dei pantaloni', 0x5E584A)
pants_seam = material('Cuciture dei pantaloni', 0x796E5B)
shoe = material('Pelle delle scarpe', 0x513E35, .63)
sole = material('Suola', 0xB2A592)

def tag(obj, group, mat):
    obj.data.materials.append(mat)
    if obj.type == 'MESH':
        for poly in obj.data.polygons:
            poly.use_smooth = True
    parts.setdefault(group, []).append(obj)
    return obj

def oval(group, mat, center, radii, segments=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=v(*center))
    obj = bpy.context.object
    obj.scale = radii[0], radii[2], radii[1]
    return tag(obj,group,mat)

def surface(group, mat, name, vertices, faces):
    data=bpy.data.meshes.new(name)
    data.from_pydata([tuple(v(*p)) for p in vertices], [], faces)
    data.update()
    obj=bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return tag(obj,group,mat)

def rings(group, mat, name, profile, segments=24, ripple=0, endcaps=True):
    points=[]; faces=[]
    for j,(y,rx,rz,z) in enumerate(profile):
        for i in range(segments):
            a=math.tau*i/segments
            fold=1+ripple*(math.sin(a*7+j*.7)+math.cos(a*4-j*.55)*.47)
            points.append((math.sin(a)*rx*fold,y,z+math.cos(a)*rz*fold))
            if j:
                k=(j-1)*segments+i
                q=(j-1)*segments+(i+1)%segments
                faces.append((k,q,q+segments,k+segments))
    if endcaps:
        faces.extend([tuple(reversed(range(segments))),
                      tuple(range(len(points)-segments,len(points)))])
    obj=surface(group,mat,name,points,faces)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj

def cord(group, mat, points, radius):
    data=bpy.data.curves.new('Filo','CURVE')
    data.dimensions='3D';data.resolution_u=5;data.bevel_depth=radius;data.bevel_resolution=1
    spline=data.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
    for pt,xyz in zip(spline.bezier_points,points):
        pt.co=v(*xyz);pt.handle_left_type=pt.handle_right_type='AUTO'
    obj=bpy.data.objects.new('Filo',data);bpy.context.collection.objects.link(obj)
    return tag(obj,group,mat)

def lock(points,width,shade):
    curve=[v(*p) for p in points];verts=[];faces=[]
    progression=(.34,.83,1,.91,.59,.22,.022)
    for i,c in enumerate(curve):
        axis=(curve[min(i+1,6)]-curve[max(0,i-1)]).normalized()
        right=axis.cross(Vector((0,0,1))).normalized()
        up=right.cross(axis).normalized()
        for j in range(8):
            a=math.tau*j/8
            p=c+(right*math.cos(a)+up*math.sin(a)*.59)*width*progression[i]
            verts.append((p.x,p.z,-p.y))
            if i:
                a=(i-1)*8+j;b=(i-1)*8+(j+1)%8
                faces.append((a,a+8,b+8,b))
    surface('Head',shade,'Ciocca',verts,faces)

head_profile=[(-.166,.021,.036,-.02),(-.143,.057,.063,-.029),(-.106,.094,.084,-.014),
              (-.057,.122,.103,0),(.005,.133,.110,.004),(.048,.133,.112,.005),
              (.095,.122,.103,.015),(.135,.099,.085,.021),(.158,.058,.057,.022),(.167,.008,.01,.022)]
rings('Head',skin,'Viso',head_profile,40)
oval('Head',hair[0],(0,.099,.033),(.143,.121,.121))
for s in [-1,1]:
    oval('Head',skin,(s*.133,-.033,.001),(.026,.036,.023))
    oval('Head',ear,(s*.147,-.035,-.011),(.009,.021,.012))
    oval('Eyes',white,(s*.055,.008,-.099),(.028,.017,.024))
    oval('Eyes',iris,(s*.053,.009,-.120),(.014,.014,.009))
    oval('Eyes',black,(s*.053,.009,-.127),(.0065,.008,.004))
    oval('Eyes',white,(s*.053-.004,.013,-.130),(.0024,.0025,.0017),10,7)
    cord('Head',hair[0],[(s*.028,.045,-.108),(s*.052,.055,-.103),(s*.079,.051,-.091)],.006)
    cord('Head',ear,[(s*.028,.010,-.108),(s*.054,.026,-.117),(s*.079,.014,-.102)],.0024)
oval('Head',skin,(0,-.038,-.105),(.016,.022,.031))
oval('Head',skin,(0,-.054,-.120),(.024,.012,.017))
cord('Head',ear,[(-.036,-.080,-.097),(0,-.085,-.110),(.034,-.077,-.099)],.0037)
rng=random.Random(44)
for side in [-1,1]:
    for j in range(17):
        x=side*rng.uniform(.028,.102)
        y=rng.uniform(-.060,-.027)
        z=-.103*math.sqrt(max(.05,1-(x/.131)**2))-.002
        oval('Head',freckle,(x,y,z),(.002,.0017,.00135),8,5)
# Locks follow sweeping lines across the forehead and flip up near the sides.
for i in range(17):
    xi=-.126+i*.0149
    z=.034+(i%5)*.021
    path=[(xi*.63,.135,z+.011),(xi*.87,.192,z-.012),(xi+.021,.213,z-.041),
          (xi+.045,.212,z-.077),(xi+.032,.186,z-.105),(xi+.006,.156,z-.128),
          (xi-.022,.141+(i%3)*.008,z-.117)]
    lock(path,.024+i%4*.003,hair[i%4])
for side in [-1,1]:
    for i in range(7):
        z=-.071+i*.028
        path=[(side*.078,.143,z+.05),(side*.116,.123,z+.057),(side*.145,.085,z+.048),
              (side*.154,.05,z+.031),(side*.148,.012,z+.025),(side*.16,-.02,z+.048),
              (side*.177,-.036,z+.058)]
        lock(path,.025+i%3*.004,hair[(i+1)%4])
for i in range(7):
    x=-.105+i*.035
    lock([(x,.111,.094),(x,.085,.126),(x,.05,.139),(x,-.01,.14),
          (x,-.054,.121),(x+.013,-.093,.108),(x+.021,-.085,.129)],.026,hair[i%3])

rings('Torso',blue,'Felpa',[(.005,.117,.086,.009),(.036,.161,.115,.008),
      (.114,.169,.113,0),(.213,.168,.117,0),(.325,.184,.119,.001),
      (.375,.179,.104,.004),(.419,.116,.087,.014),(.447,.058,.065,0)],32,.028)
rings('Torso',blue_dark,'Orlo',[(.018,.15,.111,.004),(.047,.16,.116,.004),(.064,.16,.116,.004)],28,.024)
oval('Torso',skin,(0,.485,-.004),(.053,.081,.052))
oval('Torso',shirt,(0,.42,-.071),(.064,.047,.034))
oval('Torso',blue,(0,.401,.107),(.146,.087,.095))
cord('Torso',blue_light,[(-.119,.390,-.01),(-.097,.449,.057),(0,.476,.135),(.097,.449,.057),(.119,.390,-.01)],.014)
cord('Torso',brass,[(0,.054,-.115),(0,.19,-.121),(0,.336,-.122),(0,.399,-.111)],.0035)
oval('Torso',brass,(.008,.300,-.125),(.007,.018,.006))
for side in [-1,1]:
    cord('Torso',laces,[(side*.035,.421,-.106),(side*.050,.345,-.116),(side*.052,.257,-.132)],.004)
    cord('Torso',blue_light,[(side*.063,.196,-.108),(side*.094,.161,-.105),(side*.13,.141,-.088)],.0036)
    cord('Torso',leather,[(side*.112,.40,.115),(side*.130,.425,.036),
         (side*.133,.356,-.092),(side*.129,.199,-.105),(side*.11,.070,-.073),(side*.11,.054,.084)],.020)
    cord('Torso',brass,[(side*.111,.241,-.126),(side*.147,.241,-.121),(side*.147,.208,-.120),
                        (side*.111,.208,-.128),(side*.111,.241,-.126)],.003)
oval('Torso',leather,(0,.225,.178),(.137,.194,.103))
oval('Torso',leather_edge,(0,.196,.264),(.103,.116,.040))
cord('Torso',leather_edge,[(-.115,.168,.222),(-.112,.321,.222),(0,.389,.198),(.112,.321,.222),(.115,.168,.222)],.005)

rings('SleeveUpper',blue,'Manica superiore',[(.045,.066,.071,0),(.021,.071,.069,0),
      (-.054,.065,.059,0),(-.108,.060,.055,.006),(-.171,.051,.047,.006)],22,.035)
rings('SleeveLower',blue,'Manica inferiore',[(.027,.052,.054,.002),(-.043,.056,.055,0),
      (-.105,.050,.050,0),(-.151,.048,.045,0),(-.171,.043,.041,0)],22,.046)
rings('SleeveLower',blue_dark,'Polsino',[(-.135,.049,.048,0),(-.168,.045,.043,0)],20,.045)
oval('SleeveLower',skin,(0,-.185,-.008),(.030,.042,.023))
oval('SleeveLower',skin,(.026,-.172,-.021),(.009,.020,.011))
rings('TrouserUpper',pants,'Pantalone superiore',[(.042,.073,.080,0),(-.012,.077,.079,0),
      (-.117,.067,.068,0),(-.197,.062,.060,0),(-.265,.056,.055,0)],22,.047)
rings('TrouserLower',pants,'Pantalone inferiore',[(.023,.056,.055,0),(-.065,.058,.055,0),
      (-.141,.053,.05,0),(-.199,.045,.044,0),(-.251,.044,.043,0)],22,.042)
cord('TrouserUpper',pants_seam,[(.070,.005,0),(.069,-.101,.003),(.057,-.231,0)],.0028)
cord('TrouserLower',pants_seam,[(.055,.019,0),(.056,-.074,.003),(.044,-.234,0)],.0028)
oval('Shoe',shoe,(0,-.012,-.048),(.061,.039,.096))
oval('Shoe',sole,(0,-.043,-.050),(.063,.015,.101))
for i in range(3):
    cord('Shoe',laces,[(-.018,.021,-.027-i*.017),(0,.028,-.030-i*.017),(.018,.021,-.027-i*.017)],.0026)

for name, objects in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    obj=bpy.context.object
    obj.name=name
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR',center='MEDIAN')
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')

bpy.ops.export_scene.gltf(filepath=str(ROOT/'models'/'marco.glb'), export_format='GLB', export_yup=True)
