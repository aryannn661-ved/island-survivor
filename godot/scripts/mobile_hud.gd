extends CanvasLayer
# ISLAND SURVIVOR — Godot 4 Mobile & PC HUD
# Provides Host/Join Multiplayer controls, FPS counter, Boat <-> Ship convert button,
# and simple mobile action buttons.

var world_ref: Node3D
var status_label: Label
var fps_label: Label
var convert_btn: Button
var ip_input: LineEdit


func setup(world: Node3D) -> void:
	world_ref = world
	_build_ui()
	NetworkManager.status_changed.connect(func(txt: String):
		if status_label:
			status_label.text = txt
	)


func _build_ui() -> void:
	var top_panel := PanelContainer.new()
	top_panel.position = Vector2(14, 14)
	add_child(top_panel)

	var hbox := HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 8)
	top_panel.add_child(hbox)

	status_label = Label.new()
	status_label.text = "ISLAND SURVIVOR • Solo"
	hbox.add_child(status_label)

	ip_input = LineEdit.new()
	ip_input.placeholder_text = "Host IP (e.g. 127.0.0.1)"
	ip_input.custom_minimum_size = Vector2(170, 0)
	hbox.add_child(ip_input)

	var host_btn := Button.new()
	host_btn.text = "Host"
	host_btn.pressed.connect(func(): NetworkManager.host_room())
	hbox.add_child(host_btn)

	var join_btn := Button.new()
	join_btn.text = "Join"
	join_btn.pressed.connect(func():
		var addr := ip_input.text.strip_edges()
		if addr.is_empty():
			addr = "127.0.0.1"
		NetworkManager.join_room(addr)
	)
	hbox.add_child(join_btn)

	convert_btn = Button.new()
	convert_btn.text = "Convert to Ship"
	convert_btn.pressed.connect(func():
		if world_ref:
			world_ref.toggle_boat_type()
	)
	hbox.add_child(convert_btn)

	fps_label = Label.new()
	fps_label.text = "60 FPS"
	hbox.add_child(fps_label)


func update_vessel_label(boat_type: String) -> void:
	if convert_btn:
		convert_btn.text = "Convert to Boat" if boat_type == "ship" else "Convert to Ship"


func _process(_delta: float) -> void:
	if fps_label:
		fps_label.text = "%d FPS" % Engine.get_frames_per_second()
