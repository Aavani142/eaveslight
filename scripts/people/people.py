import bpy, bmesh, sys, os, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
S=sys.argv[sys.argv.index('--')+1]; N=sys.argv[sys.argv.index('--')+2:]
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def tex(path, data=False):
    i=bpy.data.images.load(path); 
    if data: i.colorspace_settings.name='Non-Color'
    return i
for n in N:
    reset(); bpy.ops.wm.fbx_import(filepath=f'{S}/src/{n}.fbx')
    arm=bpy.data.objects['Bip01']; mesh=[o for o in bpy.data.objects if o.type=='MESH'][0]
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    for o in list(bpy.data.objects):
        if o.type=='EMPTY': bpy.data.objects.remove(o)
    for m in mesh.data.materials:
        part=m.name.split('_')[-1]; m.name=part; m.use_nodes=True; t=m.node_tree; t.nodes.clear()
        out=t.nodes.new('ShaderNodeOutputMaterial'); b=t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(b.outputs[0],out.inputs[0])
        b.inputs['Metallic'].default_value=0; b.inputs['Roughness'].default_value={'body':.88,'head':.62}.get(part,.7)
        c=t.nodes.new('ShaderNodeTexImage'); c.image=tex(f'{S}/tex/{n}_{part}_color.png'); t.links.new(c.outputs[0],b.inputs['Base Color'])
        if part=='opacity': t.links.new(c.outputs[1],b.inputs['Alpha'])
        else:
            q=t.nodes.new('ShaderNodeTexImage'); q.image=tex(f'{S}/tex/{n}_{part}_normal.png',True); k=t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0],k.inputs['Color']); t.links.new(k.outputs[0],b.inputs['Normal'])
    mesh.name='person'
    if n in ('Female_Adult_13','Male_Adult_14'):
        # an apron: a cloth grid laid over the front of the body, hung from the chest and split between the thighs
        dg=bpy.context.evaluated_depsgraph_get(); ev=mesh.evaluated_get(dg); me=ev.to_mesh(); mw=mesh.matrix_world
        vs=[mw@v.co for v in me.vertices]; tree=BVHTree.FromPolygons(vs,[tuple(p.vertices) for p in me.polygons])
        names=[g.name for g in mesh.vertex_groups]; wts=[{names[g.group]:g.weight for g in v.groups} for v in mesh.data.vertices]
        top,waist,hem=(1.27,1.02,.60) if n[0]=='F' else (1.34,1.04,.62)
        rows=[top+(hem-top)*i/30 for i in range(31)]; C=16; P=[]
        for z in rows:
            w=.095+.03*min(1,(top-z)/.2) if z>waist+.02 else .185
            line=[]
            for c in range(C+1):
                x=(c/C*2-1)*w; hit=tree.ray_cast(Vector((x,-1,z)),Vector((0,1,0)))[0]; line.append([x,hit.y if hit else None,z])
            ys=[p[1] for p in line if p[1] is not None]; lo=max(ys)
            for p in line:
                if p[1] is None: p[1]=lo
            P.append(line)
        for it in range(10): # relax so it hangs as cloth instead of clinging, never sinking into the body
            Q=[[p[:] for p in l] for l in P]
            for i,l in enumerate(P):
                for c,p in enumerate(l):
                    nb=[Q[a][b][1] for a,b in ((i-1,c),(i+1,c),(i,c-1),(i,c+1)) if 0<=a<len(P) and 0<=b<=C and abs(Q[a][b][0]-p[0])<.06]
                    s=sum(nb)/len(nb); p[1]=min(p[1],s) if P[i][c][2]>waist-.2 else s if False else min(p[1],s)
        verts=[(p[0],p[1]-.012,p[2]) for l in P for p in l]; faces=[]
        for i in range(len(P)-1):
            for c in range(C):
                a=i*(C+1)+c; faces.append((a,a+C+1,a+C+2,a+1))
        am=bpy.data.meshes.new('apron'); am.from_pydata(verts,[],faces); ao=bpy.data.objects.new('apron',am); bpy.context.collection.objects.link(ao)
        for f in am.polygons: f.use_smooth=True
        uv=am.uv_layers.new(name='UVMap')
        for lp in am.loops: v=am.vertices[lp.vertex_index].co; uv.data[lp.index].uv=(v.x*3,v.z*3)
        mt=bpy.data.materials.new('apron'); mt.use_nodes=True; pb=mt.node_tree.nodes['Principled BSDF']; pb.inputs['Base Color'].default_value=(.045,.062,.026,1) if n[0]=='F' else (.16,.022,.03,1); pb.inputs['Roughness'].default_value=.95; mt.use_backface_culling=False; am.materials.append(mt)
        from mathutils.kdtree import KDTree
        kd=KDTree(len(vs)); [kd.insert(v,i) for i,v in enumerate(vs)]; kd.balance()
        G={}
        def add(i,g,w):
            if w>1e-3:
                if g not in G: G[g]=ao.vertex_groups.new(name=g)
                G[g].add([i],w,'ADD')
        for i,v in enumerate(verts):
            if v[2]>waist-.06:
                near=kd.find_n(Vector(v),6); 
                for _,j,_ in near:
                    tot=sum(wts[j].values()) or 1
                    for g,w in wts[j].items(): add(i,g,w/tot/6)
            else:
                d=min(1,(waist-.06-v[2])/.2)*.8; L=.5+.5*math.sin(max(-1,min(1,v[0]/.15))*math.pi/2)
                add(i,'Bip01 Pelvis',1-d); add(i,'Bip01 L Thigh',d*L); add(i,'Bip01 R Thigh',d*(1-L))
        ao.parent=arm; ao.matrix_parent_inverse=arm.matrix_world.inverted(); md=ao.modifiers.new('a','ARMATURE'); md.object=arm
        sd=ao.modifiers.new('s','SOLIDIFY'); sd.thickness=.004; bpy.context.view_layer.objects.active=ao; ao.modifiers.move(1,0); bpy.ops.object.modifier_apply(modifier='s')
    bpy.ops.export_scene.gltf(filepath=f'{S}/out/{n}.glb',export_animations=False,export_yup=True,export_image_format='WEBP',export_image_quality=82,export_tangents=False,export_skins=True,export_all_influences=False)
    # portrait and full-length check render
    sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.film_transparent=True
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,.86,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
    for loc,e,col in (((-1.2,-2,2.6),70,(1,.82,.6)),((1.6,-1.2,1.6),22,(.7,.8,1))):
        l=bpy.data.lights.new('l','AREA'); l.energy=e; l.color=col; l.size=1; lo=bpy.data.objects.new('l',l); lo.location=loc; lo.rotation_euler=(Vector((0,0,1.4))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(lo)
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.lens=85
    head=(arm.matrix_world@arm.data.bones['Bip01 Head'].head_local)
    for tag,tgt,off,res in (('face',head+Vector((0,0,.05)),Vector((-.45,-1.25,.06)),(320,320)),('full',Vector((0,0,.88)),Vector((-1.4,-5.2,.3)),(420,800))):
        co.location=tgt+off; co.rotation_euler=(-off).to_track_quat('-Z','Y').to_euler(); sc.render.resolution_x,sc.render.resolution_y=res; sc.render.filepath=f'{S}/out/{n}_{tag}.png'; bpy.ops.render.render(write_still=True)
    print('DONE',n)
