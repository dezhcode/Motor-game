extends Node3D
const Bike = preload("res://scripts/bike.gd")
const Rider = preload("res://scripts/rider.gd")
const Valley = preload("res://scripts/valley.gd")
const UI = preload("res://scripts/controls.gd")
const Sound = preload("res://scripts/audio.gd")
const SCALES := [.60,.80,1.,1.]
const RANGE := [.67,.83,1.,1.14]
const SAVE := "user://riders.cfg"
var terrain:=Valley.new()
var riders:=Rider.new()
var camera:=Camera3D.new()
var ui:=UI.new()
var audio:=Sound.new()
var bike:=Bike.new()
var rival:=Bike.new(true)
var mode:="load"
var solo:=false
var assist:=true
var sound:=true
var quality:=2
var level:=2
var pilot:=0
var view:=0
var best:=-1.
var slow:=0
var fast:=0
var distant:=false
var seconds:=0.
var count:=0
var age:=0.
var clock:=0.
var buffer:=0.
var pan:=Vector2.ZERO
var drag:={}
var yaw:=0.
var pitch:=0.
var message:=""
var deadline:=0.
var face:=false
var bare:=false
var preview:=false
var playing:=false
var index:=0.
var zoom:=3.7
var film: Array[Bike]=[]
var checking:=false

func _ready() -> void:
	checking="--check-scene" in OS.get_cmdline_user_args()
	get_tree().quit_on_go_back=false
	Engine.max_fps=60
	Input.emulate_mouse_from_touch=true
	add_child(ui)
	add_child(audio)
	ui.action.connect(_action)
	_read()
	await get_tree().process_frame
	var nature := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sun := ShaderMaterial.new()
	sun.shader = preload("res://shaders/horizon.gdshader")
	sun.set_shader_parameter("ranges", preload("res://assets/ranges.jpg"))
	sky.sky_material = sun
	sky.radiance_size = Sky.RADIANCE_SIZE_64
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.fog_enabled = true
	env.fog_density = .0063
	env.fog_light_color = Color("#f4d6b7")
	env.fog_sky_affect = .02
	nature.environment = env
	add_child(nature)
	camera.fov = 60
	camera.near = .12
	camera.far = 265
	add_child(camera)
	camera.current = true
	terrain.visible = false
	add_child(terrain)
	await terrain.prepare()
	terrain.visible = true
	camera.near=.055
	Bike.build_index()
	add_child(riders)
	await riders.prepare()
	await _study()
	_quality(level)
	# First display real road and rider batches under the loading panel.
	for x in [75.,344.,0.]:
		bike.x=x
		bike.restore(true)
		riders.pose(pilot,bike,0.)
		yaw=bike.yaw
		_follow(.1)
		await get_tree().process_frame
		await get_tree().process_frame
	_home()
	if checking: await _verify()

func _study() -> void:
	var a:=Bike.new()
	var b:=Bike.new(true)
	var fields: Array[StringName]=[]
	for f in a.get_script().get_script_property_list():
		if f.usage & PROPERTY_USAGE_SCRIPT_VARIABLE: fields.append(f.name)
	for i in 1440:
		a.step(1,0,0,true,false,i*Bike.DT)
		b.step(0,0,0,false,false,i*Bike.DT)
		a.separate(b)
		if i%2==0:
			var copy:=Bike.new()
			for key in fields: copy.set(key,a.get(key))
			film.append(copy)
		if i%180==179: await get_tree().process_frame

func _read() -> void:
	var config:=ConfigFile.new()
	if checking or config.load(SAVE)!=OK: return
	quality=clampi(config.get_value("options","quality",2),0,4)
	level=quality if quality<4 else 2
	assist=config.get_value("options","assist",true)
	sound=config.get_value("options","sound",true)
	view=clampi(config.get_value("options","view",0),0,3)
	pilot=clampi(config.get_value("options","pilot",0),0,1)
	riders.hats=config.get_value("options","hats",[false,true])
	best=config.get_value("options","best",-1.)

func _save() -> void:
	if checking: return
	var config:=ConfigFile.new()
	for key in ["quality","assist","sound","view","pilot","best"]:
		config.set_value("options",key,get(key))
	config.set_value("options","hats",riders.hats)
	config.save(SAVE)

func _quality(q:int) -> void:
	level=q
	slow=0;fast=0;seconds=0;count=0
	get_viewport().msaa_3d=Viewport.MSAA_2X if q==3 else Viewport.MSAA_DISABLED
	get_viewport().scaling_3d_scale=SCALES[q]
	camera.far=265*RANGE[q]
	terrain.rock.set_shader_parameter("fine",q>=2)
	terrain.ground.set_shader_parameter("fine",q>=2)
	for piece in terrain.get_children():
		if not piece.has_meta("range"): piece.set_meta("range",piece.visibility_range_end)
		piece.visibility_range_end=piece.get_meta("range")*RANGE[q]
	riders.detail(q,mode=="garage",distant,pilot)

func _meter(dt:float) -> void:
	seconds+=dt
	count+=1
	if seconds<1.: return
	var fps:=count/seconds
	count=0
	seconds=0
	if ui.fps:
		ui.fps.text="%d FPS  /  %d%%"%[roundi(fps),roundi(get_viewport().scaling_3d_scale*100)]
	if quality==4 and mode=="ride" and clock>1:
		slow=slow+1 if fps<45 else 0
		fast=fast+1 if fps>56 else 0
		if slow>=2 and level>0: _quality(level-1)
		elif fast>=9 and level<2: _quality(level+1)

func _home() -> void:
	mode="home"
	solo=false;face=false;bare=false;preview=false;playing=false;distant=false
	drag.clear()
	bike=Bike.new()
	rival=Bike.new(true)
	rival.x=4.18;rival.z=-1.26;rival.y=Bike.ground(rival.x,rival.z)
	clock=0
	audio.enable(false)
	ui.home(self)
	riders.detail(level,false,false,pilot)
	_render(0)

func _start(lone:bool) -> void:
	solo=lone
	bike=Bike.new()
	rival=Bike.new(true)
	mode="ride";distant=false
	drag.clear()
	clock=0. if lone else -3.
	buffer=0.;yaw=0.;pitch=0.;pan=Vector2.ZERO
	slow=0;fast=0;seconds=0;count=0
	riders.detail(level,false,false,pilot)
	for trail in riders.trails:
		trail.emitting=false
		trail.restart()
		trail.emitting=false
	_hint("گشت آزاد    /    فرمان دستی" if lone else ("کمک‌فرمان روشن" if assist else "فرمان دستی"),2.5)
	ui.ride(self)
	_render(0)
	audio.enable(sound)
	if not lone: audio.beep(false)

func _hint(value:String,duration:=1.4) -> void:
	message=value
	deadline=age+duration

func _show_sheet(kind:String) -> void:
	mode=kind
	drag.clear()
	audio.enable(false)
	ui.overlay(self)

func _recover() -> void:
	bike.restore(solo)
	yaw=bike.yaw;pitch=0;pan=Vector2.ZERO
	_hint("بازگشت به مسیر")

func _studio() -> void:
	mode="garage"
	drag.clear()
	pan=Vector2(.55,.047) if face else (Vector2(2.03,.153) if preview else Vector2(1.12,.16))
	zoom=.99 if face else 3.7
	riders.detail(level,true,false,pilot)
	ui.garage(self)
	_render(0)

func _action(id:String) -> void:
	drag.clear()
	match id:
		"home": _home();return
		"garage": _studio();return
		"race","free","retry": _start(solo if id=="retry" else id=="free");return
		"settings","pause": _show_sheet(id);return
		"resume":
			mode="ride"
			ui.ride(self)
			audio.enable(sound)
			_render(0)
			return
		"reset": _recover();return
		"sound": sound=not sound
		"view":
			view=(view+1)%4
			pan=Vector2.ZERO
			_hint(UI.VIEWS[view])
		"assist": assist=not assist
		"hat": riders.hats[pilot]=not riders.hats[pilot];bare=false
		"pilot": pilot=1-pilot
		"portrait": face=not face;bare=false
		"hide": bare=not bare;face=false
		"preview":
			preview=not preview;playing=preview;index=180.
			face=false;bare=false
			if not preview: bike=Bike.new()
		"play":
			playing=not playing
			ui.buttons.play.text="مکث" if playing else "پخش"
			return
		_:
			if id.begins_with("q"):
				quality=int(id.substr(1))
				_quality(quality if quality<4 else 2)
	_save()
	if mode=="home": ui.home(self)
	elif mode=="garage": _studio()
	elif mode!="ride": ui.overlay(self)

func _back() -> void:
	match mode:
		"ride": _show_sheet("pause")
		"pause": _action("resume")
		"settings","garage","end": _home()
		"home": get_tree().quit()

func _notification(what:int) -> void:
	if what==NOTIFICATION_WM_GO_BACK_REQUEST: _back()
	if what==NOTIFICATION_APPLICATION_PAUSED or what==NOTIFICATION_APPLICATION_FOCUS_OUT:
		if mode=="ride" and not checking: _show_sheet("pause")
		if mode=="garage" and playing: _action("play");audio.enable(false)

func _input(event:InputEvent) -> void:
	if mode=="load": return
	if event is InputEventScreenTouch:
		if not event.pressed: drag.erase(event.index)
		if ui.finger(event.index,event.position,event.pressed and not event.canceled,false):
			get_viewport().set_input_as_handled()
	elif event is InputEventScreenDrag:
		if ui.finger(event.index,event.position,true,true):
			get_viewport().set_input_as_handled()
	elif event is InputEventMouseButton and event.device!=InputEvent.DEVICE_ID_EMULATION:
		if event.button_index==MOUSE_BUTTON_LEFT:
			if ui.finger(-1,event.position,event.pressed,false): get_viewport().set_input_as_handled()
		elif mode=="garage" and event.pressed:
			_zoom(1.1 if event.button_index==MOUSE_BUTTON_WHEEL_DOWN else .91)
	elif event is InputEventMouseMotion and event.device!=InputEvent.DEVICE_ID_EMULATION and event.button_mask&MOUSE_BUTTON_MASK_LEFT:
		if ui.finger(-1,event.position,true,true): get_viewport().set_input_as_handled()
	elif event is InputEventKey and event.pressed and not event.echo:
		if event.keycode==KEY_ESCAPE: _back()
		elif mode=="ride":
			match event.keycode:
				KEY_C: _action("view")
				KEY_R: _recover()
				KEY_SPACE: _show_sheet("pause")
		elif mode=="pause" and event.keycode==KEY_SPACE: _action("resume")

func _zoom(factor:float) -> void:
	zoom=clampf(zoom*factor,.44 if face else 1.9,1.9 if face else 6.)

func _unhandled_input(event:InputEvent) -> void:
	if mode!="garage" and mode!="ride": return
	if event is InputEventScreenTouch and event.pressed:
		if mode=="ride" and Rect2(ui.speed.position,Vector2(130,70)).has_point(event.position):
			ui.hide_stats=not ui.hide_stats
			ui.fps.visible=not ui.hide_stats
		else: drag[event.index]=event.position
	elif event is InputEventScreenDrag and drag.has(event.index):
		var pts:=drag.values()
		drag[event.index]=event.position
		if mode=="garage" and pts.size()==2:
			var after:=drag.values()
			_zoom(pts[0].distance_to(pts[1])/maxf(1.,after[0].distance_to(after[1])))
		else: _orbit(event.relative)
	elif event is InputEventMouseMotion and event.device!=InputEvent.DEVICE_ID_EMULATION and event.button_mask&MOUSE_BUTTON_MASK_LEFT:
		_orbit(event.relative)

func _orbit(d:Vector2) -> void:
	pan.x=wrapf(pan.x-d.x*.005,-PI,PI)
	pan.y=clampf(pan.y+d.y*.004,-.22,1.31 if mode=="garage" else .77)

func _process(dt:float) -> void:
	if mode=="load" or checking: return
	_meter(dt)
	if mode not in ["home","garage","ride"]: return
	dt=minf(.1,dt)
	age+=dt
	if mode=="ride":
		var input:=ui.values
		if Input.is_key_pressed(KEY_UP) or Input.is_key_pressed(KEY_W): input.x=1.
		if Input.is_key_pressed(KEY_DOWN) or Input.is_key_pressed(KEY_S): input.y=1.
		if Input.is_key_pressed(KEY_LEFT) or Input.is_key_pressed(KEY_A): input.z=-1.
		if Input.is_key_pressed(KEY_RIGHT) or Input.is_key_pressed(KEY_D): input.z=1.
		_advance(dt,input)
	elif mode=="garage":
		audio.enable(sound and playing)
		if playing:
			index=fmod(index+dt*60.,720.)
			ui.line.set_value_no_signal(index)
	_render(dt)

func _advance(dt:float,input:Vector3) -> void:
	buffer+=dt
	var hit:=0.
	while buffer>=Bike.DT:
		buffer-=Bike.DT
		if clock<0.:
			var n:=ceili(-clock)
			clock+=Bike.DT
			if clock>-.0001: clock=0.
			if ceili(-clock)!=n: audio.beep(clock>=0)
			continue
		bike.step(input.x,input.y,input.z,assist,solo,clock)
		hit=maxf(hit,bike.impact)
		if not solo:
			rival.step(0,0,0,false,false,clock)
			bike.separate(rival)
		clock+=Bike.DT
		if bike.x< -90 or bike.x>680 or absf(bike.z-Bike.path(bike.x))>180: _recover()
		if bike.time>=0:
			if best<0 or bike.time<best:
				best=bike.time
				_save()
			_show_sheet("end")
			break
	audio.mix_ride(bike,rival,solo,hit)

func _render(dt:float) -> void:
	var study:=mode=="garage"
	var riding:=mode=="ride"
	if study and preview:
		bike=film[int(index)]
		audio.mix_ride(bike,rival,true,0)
	var gap:=bike.pos.distance_squared_to(rival.pos)
	var visible_ai:bool=mode=="home" or (riding and not solo and gap<12544)
	if visible_ai and ((gap>625 and not distant) or (gap<400 and distant)):
		distant=not distant
		riders.detail(level,false,distant,pilot)
	riders.show_actor(pilot,true)
	riders.show_actor(1-pilot,visible_ai)
	riders.pose(pilot,bike,index/60 if preview else age,riding and view==1,bare,riding or playing)
	if visible_ai: riders.pose(1-pilot,rival,age)
	if riding:
		_follow(dt)
		ui.update_race(bike,rival,clock,message if age<deadline else "")
	elif mode=="home" or study: _showcase(study)

func _showcase(study:bool) -> void:
	var a:=pan.x if study else 2.29+.058*sin(age*.26)
	var h:=pan.y if study else .175
	var radius:=zoom if study else 3.59
	var aim:=bike.pos+Vector3.UP*(.56 if bare else .83)
	if preview: a+=bike.yaw
	if face:
		aim=riders.actors[pilot].Head.global_transform*Vector3(.014,.096,0)
		a+=bike.steer_look
	camera.fov=34 if face else 46
	camera.position=aim+radius*Vector3(cos(a)*cos(h),sin(h),sin(a)*cos(h))
	camera.position.y=maxf(camera.position.y,Bike.ground(camera.position.x,camera.position.z)+.23)
	camera.look_at(aim)
	var aspect:=get_viewport().get_visible_rect().size.aspect()
	camera.h_offset=0. if study else radius*.169*aspect
	camera.v_offset=-.12 if study and not face else 0.

func _follow(dt:float) -> void:
	camera.h_offset=0;camera.v_offset=0
	yaw=lerp_angle(yaw,bike.yaw,1.-exp(-11.*dt))
	pitch=lerpf(pitch,bike.pitch,1.-exp(-6.*dt))
	if view==1:
		var a:=bike.yaw+bike.steer_look*.37
		camera.fov=88.
		camera.position=riders.frames[pilot].global_transform*Vector3(-.095,1.56+bike.lift*.6-.08*bike.throttle,0)
		camera.look_at(camera.position+Vector3(cos(a),pitch*.75-.32,sin(a)))
		camera.rotate_object_local(Vector3.BACK,-bike.roll*.44)
		return
	if drag.is_empty():
		pan=pan.lerp(Vector2.ZERO,1.-exp(-dt*3.2))
	var a:=yaw+pan.x-(.79 if view==3 else 0.)
	var dir:=Vector3(cos(a),0,sin(a))
	var back:=7.1 if view==2 else (3.7 if view==3 else 4.55)
	var lift:=.31+pan.y-pitch*.5+(.12 if view==2 else 0.)
	camera.fov=55+absf(bike.v)*.26
	var aim:=bike.pos+Vector3.UP*.85
	# Shorten the boom when a hillside or solid rock blocks the rider.
	for i in range(1,9):
		var p:=aim+(-dir*cos(lift)+Vector3.UP*sin(lift))*back*(float(i)/8)
		var blocked:=false
		if absf(p.z-Bike.path(p.x))>3.:
			for o:Vector4 in Bike.cells.get(Vector2i(floori(p.x/10),floori(p.z/10)),[]):
				if p.y<o.w+.18 and Vector2(p.x-o.x,p.z-o.y).length_squared()<pow(o.z+.24,2):
					blocked=true
					break
		if blocked and i>=4: break
		p.y=maxf(p.y,Bike.ground(p.x,p.z)+.38)
		camera.position=p
	camera.look_at(aim+dir*(.55 if view==3 else 2.25)+Vector3.UP*(pitch*1.67-.26))
	camera.rotate_object_local(Vector3.BACK,-bike.roll*.068)

# CI runs this with real viewport coordinates and a deterministic clock.
func _touch(c: Control, id:int, pressed:bool) -> void:
	var t:=InputEventScreenTouch.new()
	t.position=get_viewport().get_final_transform()*c.get_global_rect().get_center()
	t.pressed=pressed;t.index=id
	Input.parse_input_event(t)
	await get_tree().process_frame
	await get_tree().process_frame

func _tap(key:String) -> void:
	var b:Button=ui.buttons[key]
	await _touch(b,0,true)
	await _touch(b,0,false)

func _snap(i:int) -> void:
	await get_tree().process_frame
	if DisplayServer.get_name()!="headless":
		await RenderingServer.frame_post_draw
		var shot:=get_viewport().get_texture().get_image()
		if shot.save_png("user://view%d.png"%i)!=OK: get_tree().quit(1)

func _verify() -> void:
	if terrain.tiles!=32 or terrain.instances!=14237 or terrain.route.size()!=1361 or riders.variants.size()!=54 or film.size()!=720 or film[719].x<180:
		push_error("Missing scene data")
		get_tree().quit(1);return
	await _snap(0)
	await _tap("free")
	if mode!="ride" or not solo:
		push_error("Menu touch failed")
		get_tree().quit(1);return
	await _touch(ui.pads.gas,0,true)
	await _touch(ui.pads.left,1,true)
	if ui.values!=Vector3(1,0,-1):
		push_error("Failed simultaneous gas and left "+str(ui.values))
		get_tree().quit(1);return
	for i in 120: _advance(1./60,ui.values)
	print("TURN ",bike.pos," yaw ",bike.yaw)
	if cos(bike.yaw)>-.1:
		push_error("Turn too wide")
		get_tree().quit(1);return
	await _touch(ui.pads.left,1,false)
	if ui.values!=Vector3(1,0,0):
		push_error("Lost throttle")
		get_tree().quit(1);return
	await _touch(ui.pads.gas,0,false)
	await _touch(ui.pads.brake,0,true)
	for i in 150: _advance(1./60,ui.values)
	await _touch(ui.pads.brake,0,false)
	if bike.v>=0 or ui.values!=Vector3.ZERO:
		push_error("Reverse failed")
		get_tree().quit(1);return
	await _tap("reset")
	await _tap("pause")
	if mode!="pause" or bike.v!=0:
		push_error("Reset or pause failed")
		get_tree().quit(1);return
	for i in [0,1,4,3]:
		_action("q"+str(i))
		if quality!=i: get_tree().quit(1);return
	await _snap(1)
	await _tap("resume")
	_action("q2")
	_action("reset")
	age=4.
	for tick in 176: _advance(1./60,Vector3(1,0,0))
	_render(.1)
	await _snap(4)
	for i in 4:
		_action("view")
		_render(.016)
		if i==0: await _snap(5)
		if not camera.global_transform.is_finite(): get_tree().quit(1);return
	_home()
	await _tap("garage")
	_action("pilot")
	_action("hat")
	_action("portrait")
	await _snap(2)
	_action("preview")
	_action("play")
	index=520
	_render(0)
	if pilot!=1 or playing or not preview or bike.x<90: get_tree().quit(1);return
	_action("pilot")
	_action("hat")
	_home()
	await _tap("race")
	if solo or clock>=0: get_tree().quit(1);return
	await _touch(ui.pads.gas,0,true)
	for i in 2460:
		age+=1./60
		_advance(1./60,ui.values)
		if i%20==0: _render(.1)
		if i in [545,548,551,554]:
			_render(.05)
			await get_tree().process_frame
		if i==555:
			_render(.016)
			await _snap(3)
		if mode=="end": break
	print("RACE ",bike.gate," ",bike.time," rival ",rival.gate," ",rival.x)
	if mode!="end" or bike.gate!=10 or absf(bike.time-32.958)>.05 or rival.x<570: get_tree().quit(1);return
	_action("retry")
	for i in 2500:
		_advance(1./60,Vector3(float(i>=330),0,0))
		if mode=="end": break
	print("LATE ",bike.time," rival ",rival.time)
	if mode!="end" or rival.time<0 or rival.time>=bike.time or best>=bike.time: get_tree().quit(1);return
	print("KAVIR_OK 54 meshes, dual touch, U-turn, reverse, reset, pause, quality, cameras, garage, race win/loss")
	get_tree().quit()
