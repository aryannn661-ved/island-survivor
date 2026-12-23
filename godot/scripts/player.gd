extends CharacterBody3D
# ISLAND SURVIVOR — Godot 4 Player Controller (PC + Android/iPhone)
# Supports WASD, Virtual Mobile Joystick, Jump, Sprint, Camera Orbit,
# and MultiplayerAuthority position/rotation sync.

const WALK_SPEED := 7.0
const SPRINT_SPEED := 11.5
const JUMP_VELOCITY := 7.2
const GRAVITY := 18.0
const WORLD_LIMIT := 495.0

var cam_pivot: Node3D
var camera: Camera3D
var joy_input := Vector2.ZERO
var mobile_sprint := false
var mobile_jump_queued := false
var look_sensitivity := 0.005
var yaw := 0.0
var pitch := -0.35
var sync_timer := 0.0


func _ready() -> void:
	_build_character_mesh()
	_build_collision()

	if is_multiplayer_authority():
		cam_pivot = Node3D.new()
		cam_pivot.position = Vector3(0, 1.8, 0)
		add_child(cam_pivot)

		camera = Camera3D.new()
		camera.position = Vector3(0, 2.2, 6.2)
		camera.far = 1600.0
		camera.current = true
		cam_pivot.add_child(camera)


func _build_character_mesh() -> void:
	var body := MeshInstance3D.new()
	var cap := CapsuleMesh.new()
	cap.radius = 0.42
	cap.height = 1.85
	body.mesh = cap
	body.position.y = 0.95
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.92, 0.56, 0.28)
	body.material_override = mat
	add_child(body)

	var head := MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 0.28
	head.mesh = sp
	head.position.y = 1.72
	var skin := StandardMaterial3D.new()
	skin.albedo_color = Color(0.86, 0.67, 0.52)
	head.material_override = skin
	add_child(head)


func _build_collision() -> void:
	var col := CollisionShape3D.new()
	var shape := CapsuleShape3D.new()
	shape.radius = 0.44
	shape.height = 1.85
	col.shape = shape
	col.position.y = 0.95
	add_child(col)


func _unhandled_input(event: InputEvent) -> void:
	if not is_multiplayer_authority() or cam_pivot == null:
		return
	if event is InputEventScreenDrag:
		yaw -= event.relative.x * look_sensitivity
		pitch = clamp(pitch - event.relative.y * look_sensitivity, -1.1, 0.35)
	elif event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT):
		yaw -= event.relative.x * look_sensitivity
		pitch = clamp(pitch - event.relative.y * look_sensitivity, -1.1, 0.35)


func _physics_process(delta: float) -> void:
	if not is_multiplayer_authority():
		return

	if cam_pivot:
		cam_pivot.rotation = Vector3(pitch, yaw, 0)

	# Gravity
	if not is_on_floor():
		velocity.y -= GRAVITY * delta

	# Jump
	if (Input.is_action_just_pressed("jump") or mobile_jump_queued) and is_on_floor():
		velocity.y = JUMP_VELOCITY
		mobile_jump_queued = false

	# Input vector (keyboard + mobile virtual joystick)
	var kb := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var inp := kb if kb.length() > 0.05 else joy_input

	var sprinting := Input.is_action_pressed("sprint") or mobile_sprint
	var speed := SPRINT_SPEED if sprinting else WALK_SPEED

	var forward := Vector3(sin(yaw), 0, cos(yaw))
	var right := Vector3(cos(yaw), 0, -sin(yaw))
	var dir := (right * inp.x + forward * inp.y).normalized()

	if dir.length() > 0.01:
		velocity.x = dir.x * speed
		velocity.z = dir.z * speed
		rotation.y = lerp_angle(rotation.y, atan2(dir.x, dir.z), delta * 10.0)
	else:
		velocity.x = move_toward(velocity.x, 0, speed * delta * 8.0)
		velocity.z = move_toward(velocity.z, 0, speed * delta * 8.0)

	move_and_slide()

	# Keep player inside 1 km x 1 km bounds
	global_position.x = clamp(global_position.x, -WORLD_LIMIT, WORLD_LIMIT)
	global_position.z = clamp(global_position.z, -WORLD_LIMIT, WORLD_LIMIT)

	# Broadcast position over multiplayer when connected
	sync_timer += delta
	if multiplayer.has_multiplayer_peer() and multiplayer.get_peers().size() > 0 and sync_timer >= 0.05:
		sync_timer = 0.0
		rpc("sync_transform", global_position, rotation.y)


@rpc("unreliable")
func sync_transform(pos: Vector3, rot_y: float) -> void:
	if not is_multiplayer_authority():
		global_position = global_position.lerp(pos, 0.35)
		rotation.y = lerp_angle(rotation.y, rot_y, 0.35)
