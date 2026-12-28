shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never;
void vertex(){
    float size=length(MODEL_MATRIX[0].xyz);
    MODELVIEW_MATRIX=VIEW_MATRIX*mat4(
        vec4(INV_VIEW_MATRIX[0].xyz*size,0.),
        vec4(INV_VIEW_MATRIX[1].xyz*size,0.),
        vec4(INV_VIEW_MATRIX[2].xyz*size,0.),
        MODEL_MATRIX[3]);
}
void fragment(){
    vec2 q=UV*2.-1.;
    float falloff=max(0.,1.-dot(q,q));
    ALBEDO=vec3(.96,.73,.51);
    ALPHA=clamp(COLOR.a,0.,.17)*falloff*falloff;
}
