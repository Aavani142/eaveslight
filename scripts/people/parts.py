# Splits a Rocketbox person into a head (face and hair) and an outfit, and records where every texel sits on the body.
# blender -b -P parts.py -- <folder> <name>...
import bpy, sys, numpy as np
S=sys.argv[sys.argv.index('--')+1]; N=sys.argv[sys.argv.index('--')+2:]
R=512
for n in N:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.wm.fbx_import(filepath=f'{S}/src/{n}.fbx')
    arm=bpy.data.objects['Bip01']; mesh=[o for o in bpy.data.objects if o.type=='MESH'][0]
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    for o in list(bpy.data.objects):
        if o.type=='EMPTY': bpy.data.objects.remove(o)
    names=[g.name for g in mesh.vertex_groups]; me=mesh.data; me.calc_loop_triangles(); mw=mesh.matrix_world; uv=me.uv_layers[0].data
    def kind(g):
        if 'Finger' in g or 'Hand' in g: return 0
        if 'Forearm' in g or 'UpperArm' in g or 'ForeTwist' in g: return 1
        if 'Calf' in g or 'Foot' in g or 'Toe' in g: return 2
        if 'Thigh' in g: return 3
        return 4
    W=np.zeros((len(me.vertices),5)); 
    for v in me.vertices:
        for g in v.groups: W[v.index,kind(names[g.group])]+=g.weight
    P=np.array([list(mw@v.co) for v in me.vertices])
    parts=[m.name.split('_')[-1] for m in me.materials]
    maps={p:np.zeros((R,R,9),np.float32) for p in parts}
    for t in me.loop_triangles:
        M=maps[parts[t.material_index]]; q=np.array([[uv[l].uv[0]%1.0001*R,(1-uv[l].uv[1]%1.0001)*R] for l in t.loops]); a=np.hstack([P[list(t.vertices)],W[list(t.vertices)],np.ones((3,1))])
        x0,y0=np.floor(q.min(0)-1).astype(int).clip(0,R-1); x1,y1=np.ceil(q.max(0)+1).astype(int).clip(0,R)
        if x1<=x0 or y1<=y0 or x1-x0>400: continue
        X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); d=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
        if abs(d)<1e-6: continue
        b0=((q[1,1]-q[2,1])*(X-q[2,0])+(q[2,0]-q[1,0])*(Y-q[2,1]))/d; b1=((q[2,1]-q[0,1])*(X-q[2,0])+(q[0,0]-q[2,0])*(Y-q[2,1]))/d; b2=1-b0-b1
        e=1.2/max(1,np.sqrt(abs(d))); ok=(b0>-e)&(b1>-e)&(b2>-e)
        M[y0:y1,x0:x1][ok]=(b0[...,None]*a[0]+b1[...,None]*a[1]+b2[...,None]*a[2])[ok]
    np.savez_compressed(f'{S}/maps_{n}.npz',**maps)
    for m in me.materials:
        part=m.name.split('_')[-1]; m.name=part; m.use_nodes=True; t=m.node_tree; t.nodes.clear()
        out=t.nodes.new('ShaderNodeOutputMaterial'); b=t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(b.outputs[0],out.inputs[0]); b.inputs['Metallic'].default_value=0; b.inputs['Roughness'].default_value={'body':.88,'head':.62}.get(part,.7)
        c=t.nodes.new('ShaderNodeTexImage'); c.image=bpy.data.images.load(f'{S}/tex/{n}_{part}_color.png'); t.links.new(c.outputs[0],b.inputs['Base Color'])
        if part=='opacity': t.links.new(c.outputs[1],b.inputs['Alpha'])
        else:
            i=bpy.data.images.load(f'{S}/tex/{n}_{part}_normal.png'); i.colorspace_settings.name='Non-Color'; i.scale(512,512); q=t.nodes.new('ShaderNodeTexImage'); q.image=i; k=t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0],k.inputs['Color']); t.links.new(k.outputs[0],b.inputs['Normal'])
    bpy.context.view_layer.objects.active=mesh; mesh.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    pieces={o.data.materials[o.data.polygons[0].material_index].name:o for o in bpy.data.objects if o.type=='MESH'}
    for name,want in (('head',('head','opacity')),('body',('body',))):
        for o in bpy.data.objects: o.select_set(False)
        arm.select_set(True)
        for p in want:
            if p in pieces: pieces[p].select_set(True); pieces[p].name=p
        bpy.ops.export_scene.gltf(filepath=f'{S}/parts/{n}_{name}.glb',use_selection=True,export_animations=False,export_yup=True,export_image_format='WEBP',export_image_quality=80,export_skins=True,export_all_influences=False,export_unused_images=False)
    print('DONE',n,parts)
