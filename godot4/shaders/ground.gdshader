shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D dirt : source_color, repeat_enable, filter_linear_mipmap;
uniform bool fine = true;
varying vec2 place;
void vertex(){
    place=VERTEX.xz;
}
float band(float x,float w){ return 1.0-smoothstep(0.0,w,abs(x)); }
void fragment(){
    vec2 p=place;
    float across=abs(UV.x);
    float wind=texture(dirt,p/52.0).r-.63;
    vec2 q=mat2(vec2(.8,.6),vec2(-.6,.8))*p+wind*.23;
    vec3 gravel=texture(dirt,vec2(.014+.62*abs(fract(q.x*.47)-.5),1.0-q.y*.285)).rgb;
    float sand=smoothstep(3.9,5.45,across+wind*.8);
    float side=clamp(2.0*UV.x,-1.0,1.0);
    float bend=.19*sin(p.x*.219+side*.86)+.14*sin(p.x*.087+side*2.7);
    float lane=across-1.45-bend*smoothstep(0.0,7.0,abs(p.x));
    float line=lane+.10*wind;
    float track=band(line,.31)+.44*band(lane,.97)+.42*band(line-.57+.32*sin(p.x*.13),.24);
    float lug=1.0-smoothstep(.061,.094,abs(line));
    float print_mask=step(.4,fract(p.x*8.15+side*.29+abs(line)*2.37))*lug;
    print_mask*=1.0-smoothstep(.016,.068,length(fwidth(p)));
    vec3 dust=mix(gravel,vec3(.92,.68,.43),sand*.32);
    dust*=vec3(1.04,.97,.90)*COLOR.rgb;
    dust*=1.0+wind*.32-.13*track-.21*print_mask-.08*band(across-4.22,.67);
    if(fine){
        float grain=texture(dirt,p*1.19+q*.7).r-.63;
        float dry=texture(dirt,vec2(p.x*.087,p.y*.42)).g-.48;
        dust*=1.+grain*.34+dry*.14;
    }
    ALBEDO=dust;
}
