extends Node
# ISLAND SURVIVOR — Godot 4 Multiplayer Manager (Autoload)
# Uses built-in ENetMultiplayerPeer (2–8 players, host/join by IP + port)

signal player_connected(peer_id: int)
signal player_disconnected(peer_id: int)
signal status_changed(text: String)

const DEFAULT_PORT := 7777
const MAX_CLIENTS := 8


func _ready() -> void:
	multiplayer.peer_connected.connect(_on_peer_connected)
	multiplayer.peer_disconnected.connect(_on_peer_disconnected)
	multiplayer.connected_to_server.connect(func(): status_changed.emit("Connected to Host!"))
	multiplayer.connection_failed.connect(func(): status_changed.emit("Connection Failed"))
	multiplayer.server_disconnected.connect(func(): status_changed.emit("Host Disconnected"))


func host_room(port: int = DEFAULT_PORT) -> int:
	var peer := ENetMultiplayerPeer.new()
	var err := peer.create_server(port, MAX_CLIENTS)
	if err != OK:
		status_changed.emit("Failed to host on port %d" % port)
		return err
	multiplayer.multiplayer_peer = peer
	status_changed.emit("Hosting room on port %d (Max %d players)" % [port, MAX_CLIENTS])
	return OK


func join_room(address: String, port: int = DEFAULT_PORT) -> int:
	var peer := ENetMultiplayerPeer.new()
	var err := peer.create_client(address, port)
	if err != OK:
		status_changed.emit("Failed to connect to %s:%d" % [address, port])
		return err
	multiplayer.multiplayer_peer = peer
	status_changed.emit("Connecting to %s:%d..." % [address, port])
	return OK


func leave_room() -> void:
	if multiplayer.multiplayer_peer:
		multiplayer.multiplayer_peer.close()
		multiplayer.multiplayer_peer = null
	status_changed.emit("Offline (Single Player)")


func _on_peer_connected(id: int) -> void:
	player_connected.emit(id)


func _on_peer_disconnected(id: int) -> void:
	player_disconnected.emit(id)
