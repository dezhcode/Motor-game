extends Node3D

const Bike = preload("res://scripts/bike.gd")
const ROOT := "res://assets/ride/"
var parts := {}
var rest := {}
var variants := []
var paint := []
var reader := StreamPeerBuffer.new()
var frames := []
var actors := []
var shadows := []
var trails := []
var quality := 2
var hats := [false,true]

func _read() -> Variant:
	var n := reader.get_u32()
	return bytes_to_var(reader.get_data(n)[1])

func _part(idx: int, tex: int, bytes: PackedByteArray, meshes: Dictionary) -> void:
	reader.data_array = bytes.decompress_dynamic(6000000,FileAccess.COMPRESSION_GZIP)
	reader.seek(0)
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	for channel in [Mesh.ARRAY_VERTEX,Mesh.ARRAY_NORMAL,Mesh.ARRAY_COLOR,Mesh.ARRAY_TEX_UV,Mesh.ARRAY_TEX_UV2]:
		a[channel] = _read()
	var full: PackedInt32Array = _read()
	var lite: PackedInt32Array = _read()
	var face: PackedVector3Array = _read()
	var normals: PackedVector3Array = _read()
	var shapes := []
	if not face.is_empty():
		var delta := []
		delta.resize(Mesh.ARRAY_MAX)
		delta[Mesh.ARRAY_VERTEX] = face
		delta[Mesh.ARRAY_NORMAL] = normals
		shapes.append(delta)
	var choices := []
	for indices in [full,lite]:
		if choices.size() and full.size()==lite.size():
			choices.append(choices[0])
			break
		var mesh := ArrayMesh.new()
		if shapes.size():
			mesh.add_blend_shape("Expression")
			mesh.blend_shape_mode = Mesh.BLEND_SHAPE_MODE_RELATIVE
		a[Mesh.ARRAY_INDEX] = indices
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a,shapes)
		mesh.surface_set_material(0,paint[tex+1])
		choices.append(mesh)
	meshes[idx] = choices

func prepare() -> void:
	for tex in [null,preload("res://assets/ride/identity.jpg"),preload("res://assets/ride/locks.jpg")]:
		var mat := ShaderMaterial.new()
		mat.shader=preload("res://shaders/rider.gdshader")
		if tex:
			mat.set_shader_parameter("decal",tex)
			mat.set_shader_parameter("textured",true)
		paint.append(mat)
	var info: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(ROOT+"rig.json"))
	var meshes := {}
	for i in int(info.blocks):
		var data := StreamPeerBuffer.new()
		data.data_array=FileAccess.get_file_as_bytes(ROOT+"parts%d.kav"%i)
		while data.get_available_bytes()>0:
			var k:=data.get_32()
			var tex:=data.get_32()
			var size:=data.get_32()
			_part(k,tex,data.get_data(size)[1],meshes)
		await get_tree().process_frame
	reader.clear()
	var nodes := []
	for desc in info.nodes:
		var n: Node3D
		if desc.m>=0:
			var inst := MeshInstance3D.new()
			var pair: Array = meshes[int(desc.m)]
			inst.mesh=pair[0]
			inst.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var which := 0 if desc.m<27 else 1
			var exposed: bool = desc.name.begins_with("Complexion") or desc.name.begins_with("Lids")
			var small: bool = desc.name.begins_with("Hair") or desc.name.begins_with("Tresses")
			variants.append([inst,pair,which,exposed,small])
			n=inst
		else:
			n=Node3D.new()
		n.name=desc.name
		n.position=Vector3(desc.p[0],desc.p[1],desc.p[2])
		parts[n.name]=n
		rest[n.name]=n.position
		nodes.append(n)
	for j in nodes.size():
		for k in info.nodes[j].kids: nodes[j].add_child(nodes[int(k)])
	for i in 2:
		var frame:=Node3D.new()
		add_child(frame)
		frame.add_child(parts["Raha" if i else "Arash"])
		frame.add_child(parts["Pilot%d"%i])
		frames.append(frame)
		var shade:=MeshInstance3D.new()
		var plane:=PlaneMesh.new()
		plane.size=Vector2(3.4,1.14)
		shade.mesh=plane
		var shadow_mat:=ShaderMaterial.new()
		shadow_mat.shader=preload("res://shaders/contact.gdshader")
		shade.material_override=shadow_mat
		add_child(shade); shadows.append(shade)
		trails.append(_dust())
		actors.append(_links(i))
	visible=true

func _dust() -> CPUParticles3D:
	var d:=CPUParticles3D.new()
	d.emitting=false
	d.amount=26
	d.lifetime=.69
	d.local_coords=false
	d.direction=Vector3(-1,.5,0)
	d.gravity=Vector3(0,.45,0)
	d.spread=38
	d.initial_velocity_min=.65
	d.initial_velocity_max=2.3
	d.scale_amount_min=.37
	d.scale_amount_max=1.4
	var ramp:=Gradient.new()
	ramp.colors=PackedColorArray([Color(1,.74,.42,.29),Color(.97,.75,.51,0)])
	d.color_ramp=ramp
	var grad:=GradientTexture2D.new()
	grad.width=64; grad.height=64; grad.fill=GradientTexture2D.FILL_RADIAL
	grad.fill_from=Vector2(.5,.5); grad.fill_to=Vector2(1,.5)
	var g:=Gradient.new()
	g.colors=PackedColorArray([Color.WHITE,Color(1,1,1,0)])
	grad.gradient=g
	var q:=QuadMesh.new()
	var m:=StandardMaterial3D.new()
	m.albedo_texture=grad
	m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo=true
	m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode=BaseMaterial3D.BILLBOARD_PARTICLES
	q.material=m;d.mesh=q
	add_child(d)
	return d

func detail(level: int, garage: bool, distant: bool, pilot: int = 0) -> void:
	quality=level
	for m in paint: m.set_shader_parameter("fine",garage or level>=2)
	for a in variants:
		var small: bool = not garage and (level==0 or (level==1 and (a[2]!=pilot or a[3] or a[4])) or (a[2]!=pilot and distant))
		var mesh: ArrayMesh = a[1][int(small)]
		if a[0].mesh != mesh: a[0].mesh=mesh
	for d in trails:
		d.amount= [10,17,26,36][level]

func _links(i:int) -> Dictionary:
	var id:=str(i)
	var obj:={}
	for stem in ["Motor","Front","Rear","Fork","Pilot","Head","Jacket","Rider","Hair","Helmet","Lids","Complexion"]:
		obj[stem]=parts[stem+id]
	obj.seat=obj.Rider.position-obj.Motor.position
	obj.legs=[]
	for s in [-1,1]:
		var side:=id+("R" if s==1 else "L")
		var h:={}
		for stem in ["Bicep","Sleeve","Palm","Thigh","Calf","Boot"]:
			h[stem]=parts[stem+side]
		h.s=s
		h.grip=h.Palm.position-obj.Motor.position-obj.Fork.position
		h.peg=h.Boot.position-obj.Motor.position
		h.hip=h.Thigh.position-obj.Rider.position
		h.shoulder=h.Bicep.position-obj.Rider.position-obj.Jacket.position
		h.arm=[h.Bicep,h.Sleeve,h.Sleeve.position-h.Bicep.position,h.Palm.position+Vector3(-.06554,0,0)-h.Sleeve.position]
		h.leg=[h.Thigh,h.Calf,h.Calf.position-h.Thigh.position,h.Boot.position-h.Calf.position]
		obj.legs.append(h)
	return obj

func _place(n: Node3D, a: Vector3, b: Vector3, original: Vector3) -> void:
	var axis:=original.normalized()
	var k:=maxf(0.,(b-a).length()/original.length()-1.)
	var stretch:=Basis(Vector3.RIGHT+axis*axis.x*k,Vector3.UP+axis*axis.y*k,Vector3.BACK+axis*axis.z*k)
	n.transform=Transform3D(Basis(Quaternion(axis,(b-a).normalized()))*stretch,a)

func _solve(pair: Array, a: Vector3, b: Vector3, pole:Vector3) -> void:
	var u:float=pair[2].length()
	var l:float=pair[3].length()
	var dist:=maxf(.0001,(b-a).length())
	var axis:=(b-a)/dist
	var k:=maxf(1.,dist/(u+l-.001))
	var proj:=(dist*dist+(u*u-l*l)*k*k)/(2*dist)
	var alt:=sqrt(maxf(0.,u*u*k*k-proj*proj))
	var joint:=a+axis*proj+pole.slide(axis).normalized()*alt
	_place(pair[0],a,joint,pair[2])
	_place(pair[1],joint,b,pair[3])

func show_actor(i:int,on:bool) -> void:
	frames[i].visible=on
	shadows[i].visible=on
	trails[i].visible=on
	if not on: trails[i].emitting=false

func pose(i:int,b:Bike,t:float,fp:=false,hide:=false,smoke:=true) -> void:
	var rig:Dictionary=actors[i]
	var forward:=Basis(Vector3.UP,-b.yaw)
	var pitch:=forward*Basis(Vector3.BACK,b.pitch)
	frames[i].transform=Transform3D(pitch*Basis(Vector3.RIGHT,b.roll),b.pos+Vector3.UP*(.046*absf(sin(b.roll))))
	var spin:=-b.travel/.37
	rig.Rear.rotation.z=spin
	rig.Front.rotation=Vector3(0,-b.turn,spin)
	rig.Fork.rotation.y=-b.turn
	rig.Front.position.x=.76-.29*(1-cos(b.turn))
	rig.Front.position.z=.29*sin(b.turn)
	rig.Motor.position.y=.37-(b.fork+b.rear)*.5
	rig.Motor.rotation.z=(b.rear-b.fork)/1.52
	rig.Pilot.visible=not hide
	rig.Rider.visible=not fp
	rig.Helmet.visible=hats[i]
	rig.Hair.visible=not hats[i]
	var breath:=sin(1.9*t+i)*.5+.5
	rig.Rider.position=rig.Motor.transform*rig.seat+Vector3(.29*b.lift-.018*b.throttle+.003*breath,b.lift,.074*b.load_side)
	rig.Rider.rotation=Vector3(-.27*b.roll+.12*b.load_side,-.065*b.load_side,rig.Motor.rotation.z*.45-.18*b.lift)
	rig.Jacket.position.y=-.003+.007*breath
	rig.Jacket.rotation=Vector3(.085*b.load_side,-.16*b.load_side,b.fold-.016*breath)
	rig.Head.basis=(rig.Rider.basis*rig.Jacket.basis).inverse()*Basis.from_euler(Vector3(-.68*b.roll+.017*sin(t*2.37),-b.steer_look-.095*sin(t*.93)*(1.-minf(absf(b.v)*.3,1.)),-.67*b.pitch-.092*minf(absf(b.v)/20.,1.)-.075*b.shock+.021*sin(t*1.98)))
	var phase:=fmod(t+i*1.8,4.71)
	rig.Lids.set_blend_shape_value(0,maxf(0,1.-absf(phase-1.6)*10))
	rig.Complexion.set_blend_shape_value(0,clampf(absf(b.load_side)*.62+b.shock+.24*b.throttle+.15*breath,0,1))
	if i:
		parts.Scarf.rotation=Vector3(.035*sin(t*6),.2*sin(t*7.5)+.32*b.load_side,.56-.005*absf(b.v)+.099*sin(t*10))
	else:
		parts.Pack.rotation.z=.04*sin(t*3)-.11*b.shock
	for h in rig.legs:
		h.Boot.transform=Transform3D(rig.Motor.basis,rig.Motor.transform*h.peg)
		h.Palm.transform=Transform3D(rig.Motor.basis*rig.Fork.basis,rig.Motor.transform*(rig.Fork.transform*h.grip))
		_solve(h.arm,rig.Rider.transform*(rig.Jacket.transform*h.shoulder),h.Palm.transform*Vector3(-.06554,0,0),Vector3(-.56,-.87+clampf(-b.fold*.84,0,.48),h.s*(.72+.14*b.load_side)))
		_solve(h.leg,rig.Rider.transform*h.hip,h.Boot.position,Vector3(1,.19,.14*h.s+.22*b.load_side))
	var soil:=Bike.ground(b.x,b.z)
	var dz:=(Bike.ground(b.x,b.z+.24)-Bike.ground(b.x,b.z-.24))/.48
	var dx:=(Bike.ground(b.x+.24,b.z)-Bike.ground(b.x-.24,b.z))/.48
	var up:=Vector3(-dx,1,-dz).normalized()
	var side:=(forward.x).cross(up).normalized()
	shadows[i].transform=Transform3D(Basis(up.cross(side),up,side),Vector3(b.x,soil+.045,b.z))
	shadows[i].material_override.set_shader_parameter("strength",1.-smoothstep(.06,1.6,b.y-soil))
	trails[i].transform=Transform3D(forward,b.pos-forward.x*.92+Vector3.UP*.11)
	trails[i].emitting=smoke and b.grounded and b.v>2
