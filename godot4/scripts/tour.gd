extends Node3D

const Valley = preload("res://scripts/valley.gd")
const INK := Color("#10242cef")
const PAPER := Color("#fff0d4")
const GOLD := Color("#ffac4c")
const SPOTS := [-5.0, 75.0, 344.0, 561.0]
const NAMES := ["روستا", "تنگه", "گردنه", "پایان"]
const SPEED := [9.0, 17.0, 27.0]
const SPEED_NAMES := ["آهسته", "عادی", "سریع"]
var terrain := Valley.new()
var camera := Camera3D.new()
var hud := CanvasLayer.new()
var font: Font = preload("res://assets/vazir.ttf")
var latin: Font = preload("res://assets/digits.ttf")
var meter: Label
var place: Label
var pause_btn: Button
var pace_btn: Button
var view_btn: Button
var dial: HSlider
var controls: HBoxContainer
var loading: ColorRect
var ready_to_ride := false
var running := true
var bird := false
var distance := -5.0
var pace := 1
var pan := Vector2.ZERO
var finger := -1
var seconds := 0.0
var frames := 0
var perf_window := 0.0
var fast := 0
var handoff := false

func _ready() -> void:
	Engine.max_fps = 60
	Input.emulate_mouse_from_touch = true
	get_viewport().scaling_3d_scale = .82 if OS.has_feature("mobile") else 1.0
	add_child(hud)
	_ui()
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
	# Draw representative batches under the loading screen before moving.
	for start in [SPOTS[1], SPOTS[2], SPOTS[0]]:
		distance = start
		_aim()
		await get_tree().process_frame
		await get_tree().process_frame
	loading.queue_free()
	ready_to_ride = true
	if "--check-scene" in OS.get_cmdline_user_args():
		await _verify()

func _card(bg: Color, radius: int = 18) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = bg
	style.set_corner_radius_all(radius)
	style.content_margin_left = 19
	style.content_margin_right = 19
	style.content_margin_top = 8
	style.content_margin_bottom = 8
	return style

func _text(parent: Node, value: String, size: int, col: Color, face: Font) -> Label:
	var label := Label.new()
	label.text = value
	label.add_theme_font_override("font", face)
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", col)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(label)
	return label

func _button(value: String, action: Callable, primary := false) -> Button:
	var b := Button.new()
	b.text = value
	b.custom_minimum_size = Vector2(120, 65)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", font)
	b.add_theme_font_size_override("font_size", 24)
	for state in ["normal","hover","pressed"]:
		var bg := GOLD if primary else INK
		b.add_theme_stylebox_override(state, _card(bg.lightened(.10) if state=="pressed" else bg))
	for state in ["font_color","font_hover_color","font_pressed_color","font_hover_pressed_color"]:
		b.add_theme_color_override(state, Color("#19292c") if primary else PAPER)
	b.pressed.connect(action)
	controls.add_child(b)
	return b

func _ui() -> void:
	place = _text(hud, "کویرسوار   /   روستا", 27, PAPER, font)
	place.add_theme_stylebox_override("normal",_card(INK))
	place.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	place.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	place.position += Vector2(-40, 24)
	meter = _text(hud, "FPS   —", 23, GOLD, latin)
	meter.position = Vector2(40,24)
	meter.add_theme_stylebox_override("normal", _card(INK))
	controls = HBoxContainer.new()
	controls.alignment = BoxContainer.ALIGNMENT_CENTER
	controls.add_theme_constant_override("separation",9)
	hud.add_child(controls)
	controls.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	controls.offset_top = -94
	controls.offset_bottom = -28
	for j in range(4):
		_button(NAMES[j], _goto.bind(j))
	view_btn = _button("هوایی",_view)
	pace_btn = _button("عادی",_pace)
	pause_btn = _button("مکث",_pause,true)
	dial = HSlider.new()
	dial.min_value = -5
	dial.max_value = 599
	dial.step = .1
	dial.value = distance
	dial.focus_mode = Control.FOCUS_NONE
	dial.scrollable = false
	dial.add_theme_stylebox_override("slider", _card(Color("#13242fa0"),5))
	dial.add_theme_stylebox_override("grabber_area", _card(GOLD,5))
	dial.value_changed.connect(_scrub)
	dial.drag_started.connect(func(): handoff = true)
	dial.drag_ended.connect(func(_changed: bool): handoff = false)
	hud.add_child(dial)
	dial.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	dial.offset_left = -445
	dial.offset_right = 445
	dial.offset_top = -146
	dial.offset_bottom = -102
	loading = ColorRect.new()
	loading.color = Color("#0c1b22")
	hud.add_child(loading)
	loading.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var center := CenterContainer.new()
	loading.add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var box := VBoxContainer.new()
	center.add_child(box)
	_text(box,"کویرسوار",66,GOLD,font).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_text(box,"در حال آماده‌سازی مسیر کویری",26,PAPER,font).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

func _goto(index: int) -> void:
	distance = SPOTS[index]
	pan = Vector2.ZERO
	_aim()

func _pause() -> void:
	running = not running
	pause_btn.text = "مکث" if running else "حرکت"

func _pace() -> void:
	pace = (pace+1) % SPEED.size()
	pace_btn.text = SPEED_NAMES[pace]

func _view() -> void:
	bird = not bird
	view_btn.text = "زمینی" if bird else "هوایی"
	pan = Vector2.ZERO

func _scrub(value: float) -> void:
	distance = value
	if ready_to_ride:
		_aim()

func _aim() -> void:
	var here := terrain.position_at(distance)
	var ahead := terrain.position_at(distance+12.0)
	var height := 15.0 if bird else 2.15
	var smoothed := (terrain.position_at(distance-1.0).y+terrain.position_at(distance+1.0).y+here.y*2.0)*.25
	camera.position = Vector3(here.x,smoothed+height,here.z)
	camera.look_at(ahead+Vector3.UP*(2.0 if bird else .90), Vector3.UP)
	camera.rotate_y(-pan.x)
	camera.rotate_object_local(Vector3.RIGHT,pan.y)
	dial.set_value_no_signal(distance)

func _input(event: InputEvent) -> void:
	# A finger can finish over the slider, which consumes GUI releases.
	if event is InputEventScreenTouch and not event.pressed and event.index == finger:
		finger = -1

func _unhandled_input(event: InputEvent) -> void:
	if not ready_to_ride:
		return
	if event is InputEventScreenTouch:
		if event.pressed and finger == -1:
			finger = event.index
	elif event is InputEventScreenDrag and event.index == finger:
		_drag(event.relative)
	elif event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		_drag(event.relative)
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_SPACE: _pause()
			KEY_C: _view()
			KEY_R: _goto(0)
			KEY_RIGHT: _scrub(minf(599,distance+12))
			KEY_LEFT: _scrub(maxf(-5,distance-12))

func _drag(change: Vector2) -> void:
	pan.x = wrapf(pan.x-change.x*.004,-PI,PI)
	pan.y = clampf(pan.y+change.y*.003,-.55,.76)

func _process(delta: float) -> void:
	if not ready_to_ride:
		return
	if running and not handoff:
		distance += SPEED[pace] * minf(delta,.10)
		if distance > 599:
			_goto(0)
	_aim()
	seconds += delta
	frames += 1
	if seconds < .75:
		return
	var fps := frames / seconds
	var viewport := get_viewport()
	meter.text = "%d FPS   /   %d%%" % [roundi(fps),roundi(viewport.scaling_3d_scale*100)]
	var section := 0 if distance<58 else (1 if distance<280 else (2 if distance<525 else 3))
	place.text = "کویرسوار   /   " + NAMES[section]
	if OS.has_feature("mobile"):
		fast = fast+1 if fps>54 else 0
		if fps < 29.0:
			viewport.scaling_3d_scale = maxf(.55, viewport.scaling_3d_scale-.09)
		elif fast >= 6:
			viewport.scaling_3d_scale = minf(1.0, viewport.scaling_3d_scale+.05)
			fast = 0
	seconds = 0
	frames = 0

func _tap(control: Control) -> void:
	var point := get_viewport().get_final_transform() * control.get_global_rect().get_center()
	for down in [true, false]:
		var touch := InputEventScreenTouch.new()
		touch.pressed = down
		touch.position = point
		Input.parse_input_event(touch)
		await get_tree().process_frame
		await get_tree().process_frame

func _verify() -> void:
	running = false
	if terrain.tiles != 32 or terrain.instances != 14237 or terrain.route.size() != 1361:
		push_error("Incomplete valley")
		get_tree().quit(1)
		return
	for i in range(4):
		_goto(i)
		place.text = "کویرسوار   /   " + NAMES[i]
		await get_tree().process_frame
		if DisplayServer.get_name() != "headless":
			await RenderingServer.frame_post_draw
			var snap := get_viewport().get_texture().get_image()
			if snap.save_png("user://view%d.png" % i) != OK:
				get_tree().quit(1)
				return
	await _tap(controls.get_child(2))
	var jumped := is_equal_approx(distance, SPOTS[2])
	await _tap(dial)
	await _tap(view_btn)
	await _tap(pace_btn)
	if not jumped or absf(distance-297.0)>2.0 or handoff or not bird or pace != 2:
		push_error("Tour touch navigation failed")
		get_tree().quit(1)
		return
	print("TOUCH_OK checkpoints, timeline, height, speed")
	for i in range(605):
		_scrub(float(i-5))
		if not camera.global_transform.is_finite():
			get_tree().quit(1)
			return
	print("KAVIR_OK 32 sectors, 14237 instances, 605 samples")
	get_tree().quit()
