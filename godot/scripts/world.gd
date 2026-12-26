extends Node3D
# ISLAND SURVIVOR — Godot 4 World Builder (1 km x 1 km Archipelago)
# Developer: VEDANSHHH GAMES
# Builds ocean, 5 islands with real StaticBody3D rock/cliff collisions,
# sunlight/sky, Boat/Ship vessel, player spawner, and HUD.

const MAP_SIZE := 1000.0
const WATER_LEVEL := 0.0

const ISLANDS := [
	{"name": "MainIsland", "pos": Vector3(0, 0, 0), "radius": 88.0, "height": 9.0},
	{"name": "SpitIsland", "pos": Vector3(64, 0, 48), "radius": 34.0, "height": 4.2},
	{"name": "LighthouseIsland", "pos": Vector3(-96, 0, -102), "radius": 28.0, "height": 5.5},
	{"name": "AtollIsland", "pos": Vector3(220, 0, -260), "radius": 68.0, "height": 7.5},
	{"name": "CoralPeakIsland", "pos": Vector3(-290, 0, 180), "radius": 74.0, "height": 11.0},
]

const ROCK_COLLIDERS := [
	{"pos": Vector3(-18, 2.0, -12), "radius": 3.4},
	{"pos": Vector3(24, 2.2, 16), "radius": 4.0},
	{"pos": Vector3(-34, 3.0, 22), "radius": 4.8},
	{"pos": Vector3(215, 2.5, -252), "radius": 4.2},
	{"pos": Vector3(-282, 3.0, 174), "radius": 5.0},
]

var player_script := preload("res://scripts/player.gd")
var boat_script := preload("res://scripts/boat.gd")
var hud_script := preload("res://scripts/mobile_hud.gd")

var players_root: Node3D
var boat_node: Node3D
var hud: CanvasLayer
var spawned_players := {}


func _ready() -> void:
	_setup_environment()
	_build_ocean()
	_build_islands()
	_build_rocks_with_collisions()
	_build_boat()
	_build_god_rays()

	players_root = Node3D.new()
	players_root.name = "Players"
	add_child(players_root)

	hud = CanvasLayer.new()
	hud.set_script(hud_script)
	add_child(hud)
	hud.setup(self)

	# Connect multiplayer signals
	NetworkManager.player_connected.connect(_on_player_connected)
	NetworkManager.player_disconnected.connect(_on_player_disconnected)

	# Spawn local player immediately for Single Player mode
	_spawn_player(1, Vector3(0, 6.5, 10))


func _setup_environment() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.18, 0.48, 0.85)
	sky_mat.sky_horizon_color = Color(0.84, 0.82, 0.72)
	sky_mat.ground_horizon_color = Color(0.55, 0.72, 0.82)
	sky_mat.sun_angle_max = 28.0
	sky.sky_material = sky_mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.glow_enabled = true
	env.glow_intensity = 0.55
	env.glow_bloom = 0.18
	env.fog_enabled = true
	env.fog_light_color = Color(0.95, 0.86, 0.68)
	env.fog_density = 0.0022
	env.fog_sun_scatter = 0.45

	var world_env := WorldEnvironment.new()
	world_env.environment = env
	add_child(world_env)

	# Golden sunlight with buttery soft shadows
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-34, 38, 0)
	sun.light_color = Color(1.0, 0.89, 0.68)
	sun.light_energy = 1.65
	sun.shadow_enabled = true
	sun.shadow_blur = 2.6
	sun.shadow_opacity = 0.68
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_blend_splits = true
	add_child(sun)


func _build_god_rays() -> void:
	# Lightweight mobile-friendly golden God Ray shafts angled from the sun
	var ray_mat := StandardMaterial3D.new()
	ray_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ray_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	ray_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ray_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	ray_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	ray_mat.albedo_color = Color(1.0, 0.86, 0.54, 0.09)

	var offsets := [
		Vector3(-18, 22, -10),
		Vector3(0, 26, -14),
		Vector3(16, 20, -6),
		Vector3(-8, 24, 14),
		Vector3(24, 24, 12),
	]
	for i in offsets.size():
		var shaft := MeshInstance3D.new()
		var plane := PlaneMesh.new()
		plane.size = Vector2(10.0, 56.0)
		shaft.mesh = plane
		shaft.material_override = ray_mat
		shaft.position = offsets[i]
		shaft.rotation_degrees = Vector3(56, 38 + i * 7, -18)
		add_child(shaft)


func _build_ocean() -> void:
	var ocean := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(MAP_SIZE * 1.6, MAP_SIZE * 1.6)
	plane.subdivide_width = 32
	plane.subdivide_depth = 32
	ocean.mesh = plane

	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.04, 0.32, 0.46, 0.88)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.roughness = 0.14
	mat.metallic = 0.15
	ocean.material_override = mat
	ocean.position.y = WATER_LEVEL
	add_child(ocean)


func _build_islands() -> void:
	for isl in ISLANDS:
		var body := StaticBody3D.new()
		body.name = isl["name"]
		body.position = isl["pos"]

		var mesh_inst := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.bottom_radius = isl["radius"]
		cyl.top_radius = isl["radius"] * 0.72
		cyl.height = isl["height"]
		cyl.radial_segments = 28
		mesh_inst.mesh = cyl
		mesh_inst.position.y = isl["height"] * 0.25 - 1.5

		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.32, 0.56, 0.26)
		mat.roughness = 0.88
		mat.backlight_enabled = true
		mat.backlight = Color(0.45, 0.62, 0.16)
		mesh_inst.material_override = mat
		body.add_child(mesh_inst)

		# Solid collision shape matching island mesh
		var col := CollisionShape3D.new()
		var shape := CylinderShape3D.new()
		shape.radius = cyl.bottom_radius
		shape.height = cyl.height
		col.shape = shape
		col.position = mesh_inst.position
		body.add_child(col)

		add_child(body)


func _build_rocks_with_collisions() -> void:
	var rock_mat := StandardMaterial3D.new()
	rock_mat.albedo_color = Color(0.45, 0.44, 0.41)
	rock_mat.roughness = 0.92

	for i in ROCK_COLLIDERS.size():
		var r = ROCK_COLLIDERS[i]
		var body := StaticBody3D.new()
		body.name = "Rock_%d" % i
		body.position = r["pos"]

		var mesh_inst := MeshInstance3D.new()
		var sphere := SphereMesh.new()
		sphere.radius = r["radius"]
		sphere.height = r["radius"] * 1.4
		sphere.radial_segments = 14
		sphere.rings = 8
		mesh_inst.mesh = sphere
		mesh_inst.material_override = rock_mat
		body.add_child(mesh_inst)

		# Solid collision stops players from ever walking inside rocks!
		var col := CollisionShape3D.new()
		var shape := SphereShape3D.new()
		shape.radius = r["radius"]
		col.shape = shape
		body.add_child(col)

		add_child(body)


func _build_boat() -> void:
	boat_node = Node3D.new()
	boat_node.name = "Vessel"
	boat_node.set_script(boat_script)
	boat_node.position = Vector3(26, WATER_LEVEL + 0.55, -29)
	add_child(boat_node)


func _spawn_player(peer_id: int, spawn_pos: Vector3) -> void:
	if spawned_players.has(peer_id):
		return
	var p := CharacterBody3D.new()
	p.name = "Player_%d" % peer_id
	p.set_script(player_script)
	p.position = spawn_pos
	p.set_multiplayer_authority(peer_id)
	players_root.add_child(p)
	spawned_players[peer_id] = p


func _on_player_connected(peer_id: int) -> void:
	var offset := Vector3(randf_range(-4.0, 4.0), 6.5, randf_range(-4.0, 4.0))
	_spawn_player(peer_id, Vector3(0, 6.5, 10) + offset)


func _on_player_disconnected(peer_id: int) -> void:
	if spawned_players.has(peer_id):
		spawned_players[peer_id].queue_free()
		spawned_players.erase(peer_id)


func toggle_boat_type() -> void:
	if boat_node and boat_node.has_method("convert_vessel"):
		boat_node.convert_vessel()
		if hud:
			hud.update_vessel_label(boat_node.boat_type)


func is_point_over_land(pos: Vector3, margin: float = 4.0) -> bool:
	for isl in ISLANDS:
		var d := Vector2(pos.x - isl["pos"].x, pos.z - isl["pos"].z).length()
		if d < isl["radius"] + margin:
			return true
	return false
