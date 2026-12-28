extends Node3D

# Data-only compressed arrays from the original 3D stage. Each block is
# bounded on decode. No scripts, OBJ parsing or scene generation on the road.
var reader := StreamPeerBuffer.new()
var route := PackedVector3Array()
var tiles := 0
var instances := 0
var grids := {}
var ground := ShaderMaterial.new()
var rock := ShaderMaterial.new()
var paint := ShaderMaterial.new()

func _chunk(label: String) -> void:
	var raw := FileAccess.get_file_as_bytes("res://assets/" + label + ".kav")
	reader.data_array = raw.decompress_dynamic(4000000, FileAccess.COMPRESSION_GZIP)
	reader.seek(0)
	var magic := reader.get_string(4)
	assert(magic == "KSV1")

func _array() -> Variant:
	var size := reader.get_u32()
	return bytes_to_var(reader.get_data(size)[1])

func _grid(width: int, count: int) -> PackedInt32Array:
	if grids.has(count):
		return grids[count]
	var indices := PackedInt32Array()
	for i in range(width, count):
		if i % width == 0:
			continue
		indices.append_array(PackedInt32Array([i-width-1, i, i-width, i, i-width-1, i-1]))
	grids[count] = indices
	return indices

func _mesh(width: int, mat: Material) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	var vertices: PackedVector3Array = _array()
	var normals: PackedVector3Array = _array()
	var colors: PackedColorArray = _array()
	var uv: PackedVector2Array = _array()
	var indices: PackedInt32Array = _array()
	arrays[Mesh.ARRAY_VERTEX] = vertices
	if not normals.is_empty():
		arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colors
	if not uv.is_empty():
		arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_INDEX] = _grid(width, vertices.size()) if width else indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, mat)
	return mesh

func _single(mesh: ArrayMesh, limit: float) -> void:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.visibility_range_end = limit
	node.visibility_range_end_margin = 6
	add_child(node)

func _scatter(mesh: ArrayMesh, kind: String, values: PackedFloat32Array) -> void:
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_colors = true
	batch.mesh = mesh
	batch.instance_count = values.size() >> 4
	batch.buffer = values
	instances += batch.instance_count
	var node := MultiMeshInstance3D.new()
	node.multimesh = batch
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var cutoff := 190.0
	if kind == "Tuft" or kind == "Shrub":
		cutoff = 58.0
	elif kind == "Palm" or kind == "Post":
		cutoff = 126.0
	node.visibility_range_end = cutoff
	node.visibility_range_end_margin = 6.0
	add_child(node)

func prepare() -> void:
	ground.shader = preload("res://shaders/ground.gdshader")
	ground.set_shader_parameter("dirt", preload("res://assets/trail.jpg"))
	rock.shader = preload("res://shaders/stone.gdshader")
	rock.set_shader_parameter("rock", preload("res://assets/rock.jpg"))
	paint.shader = preload("res://shaders/props.gdshader")
	for part in range(4):
		_chunk("valley" + str(part))
		if part == 0:
			route = _array()
			tiles = reader.get_u32()
		for i in range(8):
			_single(_mesh(reader.get_u32(), ground), 263.0)
		await get_tree().process_frame
	_chunk("props")
	var total := reader.get_u32()
	for i in range(total):
		var length := reader.get_u32()
		var kind := reader.get_string(length) if length else ""
		var mesh := _mesh(0, rock if kind.begins_with("Rock") else paint)
		var groups := reader.get_u32()
		if not groups:
			_single(mesh, 145.0)
		for group in range(groups):
			_scatter(mesh, kind, _array())
		if i % 5 == 0:
			await get_tree().process_frame
	reader.clear()
	grids.clear()

func position_at(x: float) -> Vector3:
	var t := clampf((x+30.0)*2.0, 0.0, route.size()-1.001)
	return route[int(t)].lerp(route[int(t)+1], t-floorf(t))
