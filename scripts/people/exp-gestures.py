import bpy, sys
S=sys.argv[sys.argv.index('--')+1]; g=sys.argv[sys.argv.index('--')+2]
for c in ('wave_01','claphands_01','gestic_laugh_low','gestic_listen_accept_01','gestic_shrug_01','cheer_01'):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.wm.fbx_import(filepath=f'{S}/anim/{g}_{c}.fbx')
    s,e=map(int,bpy.data.actions[0].frame_range); sc=bpy.context.scene; sc.frame_start=s; sc.frame_end=e; sc.render.fps=30
    bpy.ops.export_scene.gltf(filepath=f'{S}/clip/{g}_{c}.glb',export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_force_sampling=True,export_frame_step=2,export_optimize_animation_size=False,export_yup=True)
print('OK',g)
