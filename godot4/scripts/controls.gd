extends CanvasLayer
const Bike = preload("res://scripts/bike.gd")
const INK := Color("#101d24ec")
const GLASS := Color("#102028c9")
const LIGHT := Color("#fff5e3")
const GOLD := Color("#ffb04e")
const HOT := Color("#ff8939")
const MINT := Color("#73e4cf")
const FONT: Font = preload("res://assets/vazir.ttf")
const LATIN: Font = preload("res://assets/digits.ttf")
const LEVEL := ["سبک","متعادل","بالا","فوق‌العاده","خودکار"]
const NAMES := ["آرش","رها"]
const VIEWS := ["تعقیبی","اول شخص","دور","زاویه‌دار"]
var screen: Control
var buttons := {}
var pads := {}
var touches := {}
var speed: Label
var gear: Label
var clock: Label
var rank: Label
var note: Label
var counter: Label
var fps: Label
var track: Control
var bar: ColorRect
var line: HSlider
var route:=PackedVector2Array()
var markers:=[Vector2.ZERO,Vector2.ZERO]
var solo:=false
var hide_stats:=false
var values:=Vector3.ZERO
signal action(id:String)

func _ready() -> void:
	for i in 121:
		route.append(Vector2(16+i*2.4,31+Bike.path(i*5)*.86))
	reset()
	_fill(Color("#102028"))
	txt("کویرسوار",62,-250,-90,500,105,.5,.5,GOLD)
	txt("در حال آماده‌سازی مسیر و موتورها",24,-250,23,500,52,.5,.5)

func reset() -> void:
	if screen:
		screen.hide()
		screen.queue_free()
	screen=Control.new()
	add_child(screen)
	screen.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	screen.mouse_filter=Control.MOUSE_FILTER_IGNORE
	buttons.clear()
	pads.clear()
	touches.clear()
	values=Vector3.ZERO
	line=null
	fps=null

func place(c:Control,x:float,y:float,w:float,h:float,ax:=0.,ay:=0.) -> void:
	screen.add_child(c)
	c.anchor_left=ax; c.anchor_right=ax
	c.anchor_top=ay; c.anchor_bottom=ay
	c.offset_left=x; c.offset_right=x+w
	c.offset_top=y; c.offset_bottom=y+h
	c.mouse_filter=Control.MOUSE_FILTER_IGNORE

func _fill(color:Color) -> void:
	var c:=ColorRect.new()
	c.color=color
	screen.add_child(c)
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter=Control.MOUSE_FILTER_IGNORE

func card(color:Color,r:=18,border:=Color("#fff1cf34")) -> StyleBoxFlat:
	var s:=StyleBoxFlat.new()
	s.bg_color=color
	s.set_corner_radius_all(r)
	s.set_border_width_all(1)
	s.border_color=border
	return s

func panel(x:float,y:float,w:float,h:float,ax:=0.,ay:=0.,bg:=INK,r:=18) -> Panel:
	var p:=Panel.new()
	p.add_theme_stylebox_override("panel",card(bg,r))
	place(p,x,y,w,h,ax,ay)
	return p

func txt(value:String,size:int,x:float,y:float,w:float,h:float,ax:=0.,ay:=0.,color:=LIGHT,latin:=false) -> Label:
	var c:=Label.new()
	c.add_theme_font_override("font",LATIN if latin else FONT)
	c.add_theme_font_size_override("font_size",size)
	c.add_theme_color_override("font_color",color)
	c.text=value
	c.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	c.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
	place(c,x,y,w,h,ax,ay)
	return c

func btn(id:String,value:String,x:float,y:float,w:float,ax:=0.,ay:=0.,hot:=false,h:=62.,size:=24) -> Button:
	var b:=Button.new()
	b.text=value
	b.focus_mode=Control.FOCUS_NONE
	b.add_theme_font_override("font",FONT)
	b.add_theme_font_size_override("font_size",size)
	var col:=HOT if hot else INK
	for s in ["normal","hover","pressed"]:
		b.add_theme_stylebox_override(s,card(col.lightened(.17) if s=="pressed" else col,17, GOLD if hot else Color("#fff5df56")))
	for s in ["font_color","font_hover_color","font_pressed_color","font_hover_pressed_color"]:
		b.add_theme_color_override(s,INK if hot else LIGHT)
	place(b,x,y,w,h,ax,ay)
	b.mouse_filter=Control.MOUSE_FILTER_STOP
	b.pressed.connect(func(): action.emit(id))
	buttons[id]=b
	return b

func _stats(x:float,y:float,ax:float) -> void:
	fps=txt("FPS",18,x,y,158,39,ax,0,MINT,true)
	fps.add_theme_stylebox_override("normal",card(INK,13))
	fps.visible=not hide_stats

func home(g) -> void:
	reset()
	var shade:=GradientTexture2D.new()
	var colors:=Gradient.new()
	colors.colors=PackedColorArray([Color("#09131a00"),Color("#0a171dce")])
	shade.gradient=colors
	var fade:=TextureRect.new()
	fade.texture=shade
	place(fade,0,0,1,1,.46,0)
	fade.anchor_right=1;fade.anchor_bottom=1
	fade.offset_right=0;fade.offset_bottom=0
	_stats(39,28,0)
	btn("settings","کیفیت  ·  "+LEVEL[g.quality],210,23,213,0,0,false,52,21)
	btn("sound","صدا روشن" if g.sound else "صدا خاموش",435,23,142,0,0,false,52,21)
	txt("کویرسوار",32,-265,20,196,62,1,0,GOLD).horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT
	panel(-157,85,86,5,1,0,HOT,2)
	txt("مرحلهٔ ۰۱    /    رقابت با "+NAMES[1-g.pilot],25,-555,-163,485,55,1,.5,GOLD).horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT
	var title:=txt("جمعه‌های خاکی",63,-630,-105,561,122,1,.5)
	title.horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT
	title.add_theme_color_override("font_shadow_color",Color("#140c08a6"))
	title.add_theme_constant_override("shadow_offset_y",4)
	txt(NAMES[g.pilot]+"    •    "+("موتور کویری ۱۷" if not g.pilot else "موتور کویری رها"),25,-550,21,480,55,1,.5).horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT
	btn("race","شروع مسابقه",-301,103,231,1,.5,true,76,28)
	btn("free","گشت آزاد",-490,103,176,1,.5,false,76,27)
	btn("garage","موتور و سوارها",40,-94,220,0,1)

func garage(g) -> void:
	reset()
	btn("preview","توقف نمایش" if g.preview else "نمایش حرکت",40,25,178)
	_stats(-199,28,1)
	txt("برای چرخش بکش و با دو انگشت زوم کن",20,-470,83,431,47,1,0).add_theme_stylebox_override("normal",card(GLASS))
	if g.preview:
		btn("play","مکث" if g.playing else "پخش",232,25,100)
		panel(344,25,314,62)
		line=HSlider.new()
		line.min_value=0;line.max_value=719;line.step=1
		line.value=g.index
		line.focus_mode=Control.FOCUS_NONE
		line.add_theme_stylebox_override("slider",card(GLASS,5))
		line.add_theme_stylebox_override("grabber_area",card(GOLD,5))
		place(line,360,28,282,56)
		line.mouse_filter=Control.MOUSE_FILTER_STOP
		line.value_changed.connect(func(v): g.index=v; g.playing=false; buttons.play.text="پخش")
	btn("home","خانه",-436,-90,115,.5,1)
	btn("pilot","سوار  ·  "+NAMES[g.pilot],-309,-90,165,.5,1,true)
	btn("portrait","نمای کامل" if g.face else "نمای چهره",-132,-90,174,.5,1)
	btn("hide","نمایش سوار" if g.bare else "فقط موتور",54,-90,178,.5,1)
	btn("hat","کلاه  ·  "+toggle(g.riders.hats[g.pilot]),244,-90,192,.5,1)

func toggle(value:bool) -> String:
	return "روشن" if value else "خاموش"

func overlay(g) -> void:
	reset()
	_fill(Color("#07111681"))
	panel(-433,-258,866,516,.5,.5,Color("#101f26fa"),32)
	var end:bool=g.mode=="end"
	var prefs:bool=g.mode=="settings"
	var win:bool=g.rival.time<0 or g.bike.time<=g.rival.time
	var label:="تنظیمات" if prefs else ("مکث" if not end else ("برنده شدی" if win else "نفر دوم شدی"))
	txt(label,41,-370,-237,740,73,.5,.5,GOLD)
	if end:
		var score: String="زمان تو   "+stamp(g.bike.time)+"      •      بهترین زمان   "+stamp(g.best)
		txt(score,23,-400,-158,800,49,.5,.5)
	else:
		txt("کیفیت تصویر",22,-360,-158,720,49,.5,.5)
	for i in 5:
		btn("q"+str(i),LEVEL[i],-386+i*157,-98,146,.5,.5,i==g.quality,58,22)
	btn("sound","صدا  ·  "+toggle(g.sound),-386,-22,168,.5,.5,false,58,20)
	btn("hat","کلاه  ·  "+toggle(g.riders.hats[g.pilot]),-207,-22,168,.5,.5,false,58,20)
	btn("view",VIEWS[g.view],-28,-22,168,.5,.5,false,58,20)
	var locked:bool=not prefs and g.solo
	btn("assist","فرمان دستی" if locked else "کمک‌فرمان  ·  "+toggle(g.assist),151,-22,237,.5,.5,false,58,20).disabled=locked
	txt("برای دنده‌عقب، ترمز را نگه دار    •    برای چرخاندن دوربین روی تصویر بکش",21,-405,55,810,46,.5,.5,MINT)
	if prefs:
		btn("home","بازگشت",-134,138,268,.5,.5,true,72)
	else:
		btn("home","خانه",-354,138,183,.5,.5,false,72)
		btn("retry","دوباره",-158,138,209,.5,.5,end,72)
		btn("free" if end else "resume","گشت آزاد" if end else "ادامه",64,138,290,.5,.5,not end,72)

func stamp(t:float) -> String:
	var v:=maxi(0,roundi(t*100))
	return "%02d:%02d.%02d"%[v/6000,(v/100)%60,v%100]

func _map() -> void:
	track.draw_polyline(route,Color("#b39878"),4,true)
	for gate in Bike.GATES:
		track.draw_circle(Vector2(16+gate*.48,31+Bike.path(gate)*.86),3,LIGHT)
	if not solo: track.draw_circle(markers[1],6,HOT)
	track.draw_circle(markers[0],9,INK)
	track.draw_circle(markers[0],6,MINT)

func _pad(id:String,x:float,d:float,ax:float) -> void:
	var p:=Control.new()
	place(p,x,-d-32,d,d,ax,1)
	pads[id]=p
	p.draw.connect(func():
		var on:=touches.values().has(id)
		var a:=d*.5
		var mid:=Vector2(a,a)
		var ink:=INK if on or id=="gas" else LIGHT
		p.draw_circle(mid,a-2,GOLD if on else (Color("#ff8638ed") if id=="gas" else GLASS),true,-1,true)
		p.draw_circle(mid,a-2,GOLD if id=="gas" else Color("#fff6dfb0"),false,2.5,true)
		if id=="right" or id=="left":
			var s:=1. if id=="right" else -1.
			p.draw_polyline(PackedVector2Array([mid+Vector2(-10*s,-22),mid+Vector2(12*s,0),mid+Vector2(-10*s,22)]),ink,7,true)
		else:
			if id=="gas":
				for y in [-25.,-9.]:
					p.draw_polyline(PackedVector2Array([mid+Vector2(-20,y+14),mid+Vector2(0,y-3),mid+Vector2(20,y+14)]),ink,5,true)
			else:
				p.draw_circle(mid-Vector2(0,13),13,ink,false,3,true)
				p.draw_line(mid-Vector2(0,21),mid-Vector2(0,12),ink,3,true)
				p.draw_circle(mid-Vector2(0,7),1.8,ink)
			p.draw_string(FONT,Vector2(0,a+33), "گاز" if id=="gas" else "ترمز",HORIZONTAL_ALIGNMENT_CENTER,d,23,ink)
	)

func ride(g) -> void:
	reset()
	solo=g.solo
	btn("pause","مکث",38,21,90,0,0,false,58,21)
	btn("view","دوربین",138,21,110,0,0,false,58,21)
	btn("reset","بازگشت به مسیر",258,21,185,0,0,false,58,21)
	_stats(38,89,0)
	track=panel(-160,21,320,60,.5,0,GLASS,26)
	track.draw.connect(_map)
	panel(-352,21,310,80,1,0)
	speed=txt("0",38,-190,24,77,55,1,0,LIGHT,true)
	txt("KM/H",14,-113,37,58,32,1,0,LIGHT,true)
	gear=txt("1",21,-101,65,40,26,1,0,GOLD,true)
	bar=ColorRect.new()
	bar.color=HOT
	place(bar,-179,82,10,5,1,0)
	clock=txt("",21,-344,57,147,34,1,0,LIGHT,true)
	rank=txt("",20,-344,25,147,35,1,0,GOLD)
	counter=txt("",64,-154,113,308,105,.5,0)
	counter.add_theme_color_override("font_shadow_color",INK)
	counter.add_theme_constant_override("shadow_offset_y",3)
	note=txt("",21,-207,-91,414,51,.5,1)
	note.add_theme_stylebox_override("normal",card(GLASS,25))
	_pad("left",46,116,0)
	_pad("right",179,116,0)
	_pad("brake",-316,115,1)
	_pad("gas",-182,142,1)

func update_race(b:Bike,r:Bike,t:float,msg:String) -> void:
	speed.text=str(roundi(absf(b.v)*3.6))
	gear.text="R" if b.v<-.2 else str(b.gear)
	bar.size.x=b.rpm*.0089
	clock.text=stamp(t)
	rank.text="گشت آزاد" if solo else ("رتبه ۱ از ۲" if b.x>=r.x else "رتبه ۲ از ۲")
	counter.text=(str(ceili(-t)) if t<0 else ("برو" if t<.7 and not solo else ""))
	if msg!="": note.text=msg
	elif not solo and b.gate<10:
		note.text="به مسیر برگرد" if b.x>Bike.GATES[b.gate]+1 else "ایستگاه %d از ۱۰     /     %d متر"%[b.gate+1,maxi(0,roundi(Bike.GATES[b.gate]-b.x))]
	else: note.text=""
	note.visible=not note.text.is_empty()
	markers[0]=Vector2(clampf(16+b.x*.48,12,308),clampf(31+b.z*.86,10,50))
	markers[1]=Vector2(clampf(16+r.x*.48,12,308),clampf(31+r.z*.86,10,50))
	track.queue_redraw()

func finger(idx:int,at:Vector2,down:bool,dragging:bool) -> bool:
	if dragging and not touches.has(idx): return false
	var old:String=touches.get(idx,"")
	var id:=""
	if down:
		for key in pads:
			if pads[key].get_global_rect().grow(7).has_point(at):
				id=key
				break
	if id=="" and not touches.has(idx): return false
	if down: touches[idx]=id
	else: touches.erase(idx)
	if old!=id:
		if old!="": pads[old].queue_redraw()
		if id!="": pads[id].queue_redraw()
		var keys:=touches.values()
		values=Vector3(float(keys.has("gas")),float(keys.has("brake")),int(keys.has("right"))-int(keys.has("left")))
	return true
