extends Node
const Bike = preload("res://scripts/bike.gd")
const ENGINE := [1450.,2650.,6750.,8500.]
var loops: Array[AudioStreamPlayer] = []
var land: AudioStreamPlayer
var signal_tone: AudioStreamPlayer
var active := false

func _player(stream: AudioStream) -> AudioStreamPlayer:
	var p:=AudioStreamPlayer.new()
	p.stream=stream
	add_child(p)
	return p

func _ready() -> void:
	for file in ["idle.wav","cruise.wav","power.wav","high.wav","wind.mp3","skid.mp3","power.wav"]:
		var p:=_player(load("res://assets/ride/"+file))
		p.volume_db=-75
		loops.append(p)
	land=_player(preload("res://assets/ride/land.mp3"))
	var tone:=AudioStreamWAV.new()
	tone.mix_rate=22050
	tone.format=AudioStreamWAV.FORMAT_16_BITS
	var buf:=PackedByteArray()
	buf.resize(8192)
	for i in 4096:
		buf.encode_s16(i*2,roundi(6500*sin(i*TAU*640./22050)*sin(PI*i/4096)))
	tone.data=buf
	signal_tone=_player(tone)

func enable(on:bool) -> void:
	if active==on: return
	active=on
	for p in loops:
		if on: p.play()
		else: p.stop()
	if not on:
		signal_tone.stop()
		land.stop()

func beep(go:bool) -> void:
	if active:
		signal_tone.pitch_scale=1.55 if go else 1.
		signal_tone.play()

func mix_ride(b:Bike,r:Bike,solo:bool,hit:float) -> void:
	if not active: return
	for i in 4:
		var lo:float=ENGINE[maxi(0,i-1)]
		var hi:float=ENGINE[mini(3,i+1)]
		var w:=1.
		if i>0: w*=smoothstep(lo,ENGINE[i],b.rpm)
		if i<3: w*=1.-smoothstep(ENGINE[i],hi,b.rpm)
		loops[i].pitch_scale=clampf(b.rpm/ENGINE[i],.48,1.85)
		loops[i].volume_db=linear_to_db(.0001+sqrt(w)*(.26+.25*b.throttle))
	loops[4].volume_db=linear_to_db(.001+absf(b.v)*.011)
	loops[5].volume_db=linear_to_db(.0001+minf(.29,absf(b.slide)*2) * float(b.grounded))
	loops[6].volume_db=-78 if solo else linear_to_db(.17/(1.+b.pos.distance_to(r.pos)*.22))
	loops[6].pitch_scale=clampf(r.rpm/6750.,.45,1.55)
	if hit>2.2:
		land.volume_db=linear_to_db(minf(.61,hit*.08))
		land.play()
