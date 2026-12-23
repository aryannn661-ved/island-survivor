extends Node3D
# ISLAND SURVIVOR — Godot 4 Boat <-> Ship Vessel Controller
# Supports converting between Original Wooden Sailboat and double-mast Explorer Ship,
# plus automatic unstuck recovery to navigable deep water.

@export var boat_type := "boat" # "boat" | "ship"

var boat_group: Node3D
var ship_group: Node3D
var bob_time := 0.0


func _ready() -> void:
	_build_boat_mesh()
	_build_ship_mesh()
	_apply_type()


func _build_boat_mesh() -> void:
	boat_group = Node3D.new()
	boat_group.name = "OriginalBoat"
	add_child(boat_group)

	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.46, 0.28, 0.14)

	var hull := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(2.4, 0.75, 5.2)
	hull.mesh = box
	hull.material_override = wood
	boat_group.add_child(hull)

	var mast := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.08
	cyl.bottom_radius = 0.11
	cyl.height = 4.6
	mast.mesh = cyl
	mast.position = Vector3(0, 2.5, 0)
	mast.material_override = wood
	boat_group.add_child(mast)

	var sail := MeshInstance3D.new()
	var sail_box := BoxMesh.new()
	sail_box.size = Vector3(2.6, 2.8, 0.12)
	sail.mesh = sail_box
	sail.position = Vector3(0, 3.0, 0.15)
	var sail_mat := StandardMaterial3D.new()
	sail_mat.albedo_color = Color(0.97, 0.94, 0.86)
	sail.material_override = sail_mat
	boat_group.add_child(sail)


func _build_ship_mesh() -> void:
	ship_group = Node3D.new()
	ship_group.name = "ExplorerShip"
	add_child(ship_group)

	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.35, 0.20, 0.10)

	var hull := MeshInstance3D.new()
	var box := BoxMesh.new()
	box.size = Vector3(4.2, 1.6, 10.5)
	hull.mesh = box
	hull.material_override = wood
	ship_group.add_child(hull)

	var cabin := MeshInstance3D.new()
	var cbox := BoxMesh.new()
	cbox.size = Vector3(3.6, 1.7, 3.0)
	cabin.mesh = cbox
	cabin.position = Vector3(0, 1.5, -3.1)
	cabin.material_override = wood
	ship_group.add_child(cabin)

	var sail_mat := StandardMaterial3D.new()
	sail_mat.albedo_color = Color(0.98, 0.95, 0.88)

	for z_off in [-0.5, 2.6]:
		var mast := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.12
		cyl.bottom_radius = 0.16
		cyl.height = 7.4
		mast.mesh = cyl
		mast.position = Vector3(0, 4.0, z_off)
		mast.material_override = wood
		ship_group.add_child(mast)

		var sail := MeshInstance3D.new()
		var sbox := BoxMesh.new()
		sbox.size = Vector3(4.4, 4.0, 0.14)
		sail.mesh = sbox
		sail.position = Vector3(0, 4.4, z_off + 0.18)
		sail.material_override = sail_mat
		ship_group.add_child(sail)


func _apply_type() -> void:
	var is_ship := boat_type == "ship"
	if boat_group:
		boat_group.visible = not is_ship
	if ship_group:
		ship_group.visible = is_ship


func convert_vessel() -> void:
	boat_type = "boat" if boat_type == "ship" else "ship"
	_apply_type()
	ensure_deep_water()
	if multiplayer.has_multiplayer_peer() and multiplayer.get_peers().size() > 0:
		rpc("sync_boat_type", boat_type, global_position)


func ensure_deep_water() -> void:
	var world := get_parent()
	if world and world.has_method("is_point_over_land"):
		if world.is_point_over_land(global_position, 5.0):
			# Push gently outward toward open ocean so vessel never gets stuck
			global_position += Vector3(12, 0, -12)


@rpc("reliable", "any_peer")
func sync_boat_type(new_type: String, pos: Vector3) -> void:
	boat_type = new_type
	global_position = pos
	_apply_type()


func _process(delta: float) -> void:
	bob_time += delta
	var base_y := 1.05 if boat_type == "ship" else 0.55
	position.y = base_y + sin(bob_time * 1.4) * 0.12
	rotation.z = sin(bob_time * 0.9) * 0.025
