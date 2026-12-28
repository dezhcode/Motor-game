extends RefCounted

# Same SI axes, gate positions and 120 Hz integration as the WebGL game.
const DT := 1.0/120.0
const GATES := [44.,96.,151.,209.,274.,329.,390.,456.,526.,590.]
const PLAN := [[0,0],[35,0],[102,14],[196,-19],[254,-13],[333,12],[391,2],[470,-23],[548,0],[620,0]]
const HILLS := [[-50,0],[18,0],[38,.8],[55,.2],[91,3.4],[121,1.3],[162,2.8],[205,.7],[240,2.1],[263,1.5],[311,6],[355,10],[409,1],[456,2],[489,.1],[526,2],[562,0],[650,0]]
const JUMPS := [[133,2.1],[232,1.3],[368,2.2],[511,1.35]]
const RATIOS := [0.,910.,610.,450.,360.,310.]
static var cells := {}
var x := 0.0
var z := 1.45
var y := 0.0
var yaw := 0.0
var roll := 0.0
var pitch := 0.0
var turn := 0.0
var v := 0.0
var vy := 0.0
var pitch_rate := 0.0
var slide := 0.0
var travel := 0.0
var throttle := 0.0
var fork := 0.0
var rear := 0.0
var fork_speed := 0.0
var rear_speed := 0.0
var gear := 1
var rpm := 1400.0
var gate := 0
var time := -1.0
var impact := 0.0
var grounded := true
var ai := false
var lift := 0.0
var lift_speed := 0.0
var load_side := 0.0
var fold := 0.0
var shock := 0.0
var air := 0.0
var steer_look := 0.0
var pos: Vector3:
	get: return Vector3(x,y,z)

static func profile(nodes: Array, at: float) -> float:
	for i in range(1,nodes.size()):
		if at < nodes[i][0]:
			return lerpf(nodes[i-1][1],nodes[i][1],smoothstep(nodes[i-1][0],nodes[i][0],at))
	return nodes[-1][1]

static func path(at: float) -> float:
	return profile(PLAN,at)

static func heading(at: float) -> float:
	return atan2(path(at+1)-path(at-1),2.)

static func ground(a: float,b: float) -> float:
	var e := absf(b-path(a))
	var road := profile(HILLS,a)+smoothstep(2,15,a)*(.043*sin(.56*a+.4*b)+.036*cos(b*2.4+a*.14)+.016*sin(a*1.31))
	for jump in JUMPS:
		var u: float = a-jump[0]
		if u > -14 and u < 10:
			road += jump[1]*(pow((u+14)/14,1.7) if u<=0 else 1-smoothstep(0,10,u))
	if e<4.5 and a>-110 and a<700:
		return road
	var wild := 3.6*sin(a*.046+b*.032)+2.4*cos(b*.086-a*.021)+1.5*cos(.09*a+.07*b)+.32*sin(a*.4+b*.27)+.21*sin(.48*b)
	return road+smoothstep(4.5,11,e)*(.28+.19*sin(a*.45+b)) + smoothstep(6,40,e)*wild+smoothstep(40,170,e)*(6+6*sin(a*.023)*cos(b*.023))+smoothstep(0,45,maxf(absf(a-295)-405,absf(b)-290))*35

static func build_index() -> void:
	if not cells.is_empty(): return
	var data: PackedFloat32Array = bytes_to_var(FileAccess.get_file_as_bytes("res://assets/ride/solids.kav").decompress_dynamic(500000,FileAccess.COMPRESSION_GZIP).slice(4))
	for i in range(0,data.size(),4):
		var o := Vector4(data[i],data[i+1],data[i+2],data[i+3])
		var margin := o.z+1
		for a in range(floori((o.x-margin)/10),floori((o.x+margin)/10)+1):
			for b in range(floori((o.y-margin)/10),floori((o.y+margin)/10)+1):
				var key := Vector2i(a,b)
				if not cells.has(key): cells[key] = []
				cells[key].append(o)

func _init(opponent := false) -> void:
	ai = opponent
	if ai:
		x = .38
		z = -1.45
	y = ground(x,z)

func restore(free: bool) -> void:
	x = clampf(x,-55,635) if free else (GATES[gate-1]+1 if gate else 0.)
	z = path(x)+1.45
	y = ground(x,z)
	yaw = heading(x)
	v=0; vy=0; pitch=0; roll=0; turn=0; pitch_rate=0; slide=0
	lift=0; lift_speed=0; fork=0; rear=0; fork_speed=0; rear_speed=0
	throttle=0; grounded=true; air=0; gear=1; rpm=1400; shock=0

func target(side: float, lock: float) -> float:
	var ahead := clampf(absf(v)*.75+4,5,23)
	var across := path(x+ahead)+side-z
	var err := wrapf(atan2(across,ahead)-yaw,-PI,PI)
	return clampf(atan2(3.04*sin(clampf(err,-1.4,1.4)),Vector2(ahead,across).length())/lock,-1,1)

func collide(speed: float) -> void:
	var key := Vector2i(floori(x/10),floori(z/10))
	if not cells.has(key): return
	for o: Vector4 in cells[key]:
		if y>o.w: continue
		var d := Vector2(x-o.x,z-o.y)
		if d.length_squared() >= (o.z+.43)*(o.z+.43): continue
		var n := d.normalized()
		if n==Vector2.ZERO: n=Vector2.LEFT
		x=o.x+n.x*(o.z+.433)
		z=o.y+n.y*(o.z+.433)
		var into := n.dot(Vector2(cos(yaw),sin(yaw)))
		if into*v<0:
			impact=speed*absf(into)
			v*=maxf(-.12,1-1.24*absf(into))

func separate(other) -> void:
	var d := Vector2(x-other.x,z-other.z)
	if d.length()>.85 or absf(y-other.y)>1.2: return
	var shift := d.normalized()*(.85-d.length())*.5
	x+=shift.x; z+=shift.y; other.x-=shift.x; other.z-=shift.y
	if x<other.x: v=minf(v,other.v+.1)
	else: other.v=minf(other.v,v+.1)

func step(gas: float,brake: float,steer: float,assist: bool,free: bool,clock: float) -> void:
	var gap := absf(z-path(x))
	var speed := absf(v)
	var sand := smoothstep(4.45,7,gap)
	var lock := minf(.61,atan2(18.24,2+v*v))
	if ai:
		var pace := 21.95+1.25*sin(x*.087)-2.8*smoothstep(0,.36,absf(heading(x+12)-heading(x)))
		gas=clampf((pace-speed)*.55+.28,0,1)
		brake=clampf((speed-pace-1.5)*.28,0,1)
		steer=target(-1.45+.32*sin(x*.07),lock)
	elif assist and not free and v>=0 and gap<5.4 and absf(wrapf(yaw-heading(x),-PI,PI))<.85 and absf(steer)<.06:
		steer=.86*target(1.3,lock)
	if time>=0:
		gas=0; brake=.65 if speed>.18 else 0.; steer=0
	throttle=lerpf(throttle,gas,1-exp(-11*DT))
	turn=lerpf(turn,steer*lock,1-exp(-10.6*DT))
	var dx := .76*cos(yaw)
	var dz := .76*sin(yaw)
	var grade := atan2(ground(x+dx,z+dz)-ground(x-dx,z-dz),1.52) if grounded else 0.
	var grip := (.98-.43*sand)*9.81*cos(grade)
	var yaw_rate := clampf(v*tan(turn)/1.52,-grip/maxf(speed,.1),grip/maxf(speed,.1))
	var lateral := yaw_rate*v
	var room := sqrt(maxf(.08,grip*grip-lateral*lateral))
	var drive := throttle*minf(6.88 if ai else 6.45,(85. if ai else 75.)/maxf(speed,1))
	var stop := brake*(10. if v>.16 else 2.4)
	var drag := .39+1.12*sand+.085*sand*speed+.0054*speed*speed
	var acc := clampf(drive-stop,-room,room)-9.81*sin(grade)-signf(v)*drag if grounded else -.003*v*speed
	v=clampf(v+acc*DT,-3.6,29)
	if speed<.17 and gas==0 and brake==0 and absf(grade)<.38: v=0
	if grounded: yaw=wrapf(yaw+yaw_rate*DT,-PI,PI)
	slide=lerpf(slide,lateral*(.003+.011*sand+.007*brake) if grounded else 0.,1-exp(-6*DT))
	roll=lerpf(roll,atan2(lateral,9.81)*.91 if grounded else 0.,1-exp(-DT*(6. if grounded else 1.2)))
	travel+=v*DT
	x+=cos(yaw-slide)*v*DT*cos(grade); z+=sin(yaw-slide)*v*DT*cos(grade)
	impact=0
	collide(speed)
	dx=.76*cos(yaw); dz=.76*sin(yaw)
	var hf := ground(x+dx,z+dz)
	var hr := ground(x-dx,z-dz)
	var base := (hf+hr)/2
	var slope := atan2(hf-hr,1.52)
	vy-=9.81*DT
	y+=vy*DT
	var touch := base+(0. if grounded else .76*absf(sin(slope-pitch)))
	if y<=base+.00003 or (y<=touch and vy<v*sin(slope)-.9 and y-base<.07):
		if not grounded:
			var kick := maxf(0,v*sin(slope)-vy)
			impact=maxf(impact,kick)
			var bias := clampf((pitch-slope)*2,-.28,.28)
			fork_speed+=minf(6,kick*(.97-bias)); rear_speed+=minf(5.6,kick*(.88+bias))
			v*=1-minf(.32,maxf(0,kick-4)*.035+absf(pitch-slope)*.08)
		grounded=true
		vy=clampf((base-y)/DT+vy,v*sin(slope)-.55,v*sin(slope)+.55)
		y=base
		pitch_rate=lerpf(pitch_rate,clampf((slope-grade)/DT,-.55,.55),1-exp(-DT*22))
		pitch=slope
	else:
		grounded=false
		pitch_rate+=(-1.31+.29*gas-.55*brake-2.5*pitch_rate)*DT
		pitch=clampf(pitch+pitch_rate*DT,-.52,.55)
	var ft := clampf(-acc*.004,-.024,.055) if grounded else -.024
	var rt := clampf(acc*.003,-.018,.036) if grounded else -.021
	fork_speed=(fork_speed+DT*576*(ft-fork))/(1+1.17*24*DT)
	rear_speed=(rear_speed+DT*484*(rt-rear))/(1+1.17*22*DT)
	fork=clampf(fork+fork_speed*DT,-.035,.139)
	rear=clampf(rear+rear_speed*DT,-.035,.121)
	# Damped seat travel plus weight transfer through the bars and foot pegs.
	var ahead := clampf(speed*.3,1.7,6.8)
	var hill := ground(x+ahead*cos(yaw),z+ahead*sin(yaw))
	var crest := clampf((atan2(hill-base,ahead)-slope)*7+maxf(slope,0)*4.1,0,1)
	air=0.0 if grounded else air+DT
	shock=maxf(shock*exp(-DT*7.5),minf(1,impact*.20))
	load_side=lerpf(load_side,lateral/9.81 if grounded else 0.,1-exp(-DT*9))
	var rise := clampf(speed/20,0,1)*(.013+.039*sand+.093*crest)
	var stand := clampf(rise+(0. if grounded else .073+.061*clampf((air-.26)*3,0,1))+.018*absf(load_side)-.055*shock,0,.135)
	lift_speed=(lift_speed+DT*441*(stand-lift))/(1+32.76*DT)
	lift=clampf(lift+lift_speed*DT,-.004,.14)
	fold=lerpf(fold,clampf(-.092*minf(1,speed/20)-.155*throttle+.167*brake-1.25*lift-.26*shock-.27*pitch,-.51,.215),1-exp(-DT*10))
	steer_look=lerpf(steer_look,clampf(.28*load_side+.77*(turn*.88+yaw_rate*.26),-.57,.57),1-exp(-DT*11))
	if gear<5 and speed*RATIOS[gear]>7850: gear+=1
	if gear>1 and speed*RATIOS[gear]<3850: gear-=1
	rpm=lerpf(rpm,clampf(1280+speed*RATIOS[gear]*.83+gas*(750. if grounded else 2250.),1250,9350),1-exp(-12*DT))
	if not free and gate<GATES.size():
		var gx: float=GATES[gate]
		if absf(gx-x)<.65 and absf(z-path(gx))<5.9 and v*cos(yaw)>0:
			gate+=1
			if gate==GATES.size(): time=clock
