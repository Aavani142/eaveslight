import bpy, sys
S=sys.argv[sys.argv.index('--')+1]; g=sys.argv[sys.argv.index('--')+2]
for c in ('idle_breathe_01','idle_neutral_01','walk_neutral','sit_table_breathe_01','sit_chair_breathe_01','gestic_talk_neutral_01','drink_idle'):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.wm.fbx_import(filepath=f'{S}/anim/{g}_{c}.fbx')
    s,e=map(int,bpy.data.actions[0].frame_range); sc=bpy.context.scene; sc.frame_start=s; sc.frame_end=e; sc.render.fps=30
    bpy.ops.export_scene.gltf(filepath=f'{S}/clip/{g}_{c}.glb',export_animations=True,export_animation_mode='ACTIVE_ACTIONS',export_force_sampling=True,export_frame_step=1 if 'walk' in c else 3,export_optimize_animation_size=False,export_yup=True)
print('OK',g)
