shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
uniform float strength = 1.;
void fragment(){
    vec2 q=UV*2.-1.;
    float body=1.-smoothstep(.0,1.,length(q));
    float tyre=1.-smoothstep(.0,.32,length(vec2(abs(q.x)-.45,q.y*.72)));
    ALBEDO=vec3(.065,.024,.017);
    ALPHA=strength*clamp(.68*body+.5*tyre,0.,.88);
}
