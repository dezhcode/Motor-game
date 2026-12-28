shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D decal : source_color, hint_default_white, filter_linear_mipmap_anisotropic;
uniform bool textured = false;
uniform bool fine = true;
varying vec3 local;
void vertex(){local=VERTEX;}
void fragment(){
    vec3 N=normalize((INV_VIEW_MATRIX * vec4(NORMAL,0.)).xyz);
    vec3 V=normalize((INV_VIEW_MATRIX * vec4(VIEW,0.)).xyz);
    vec3 L=normalize(vec3(-.53,.85,-.72));
    vec3 R=reflect(-V,N);
    vec3 base=COLOR.rgb;
    if(textured) base*=texture(decal,UV).rgb;
    if(fine && COLOR.a>.3 && COLOR.a<.8) {
        vec2 weave=local.xy+vec2(.75,.42)*local.z;
        float filt=1.-smoothstep(.001,.003,length(fwidth(weave)));
        base*=1.+.05*filt*sin(weave.x*1600.)*sin(weave.y*1600.)+.024*sin(weave.x*105.+weave.y*47.);
    }
    float metal=UV2.x;
    float smoothness=1.-UV2.y;
    float diffuse=max(0.,dot(N,L));
    float spec=pow(max(dot(R,L),0.),mix(9.,110.,smoothness));
    float edge=pow(clamp(1.-dot(V,N),0.,1.),3.);
    vec3 env=mix(vec3(.55,.31,.17),vec3(.56,.75,.93),smoothstep(-.1,.13,R.y));
    vec3 light=mix(vec3(.47,.35,.30),vec3(.78,.82,.90),N.y*.5+.5)+vec3(.57,.48,.35)*diffuse;
    vec3 color=base*light+(.14+metal*.55)*smoothness*spec;
    color=mix(color,base*env*1.36+vec3(.55*spec),metal*.74);
    color+=edge*vec3(.17,.17,.16)*(.44+smoothness);
    if(COLOR.a>.85)color+=base*.5;
    ALBEDO=color;
}
