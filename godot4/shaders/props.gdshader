shader_type spatial;
render_mode unshaded, cull_disabled;
varying vec3 tint;
void vertex(){
    vec3 n=normalize(MODEL_NORMAL_MATRIX*NORMAL);
    float sun=max(0.0,dot(n,vec3(-.443,.595,-.658)));
    tint=COLOR.rgb*mix(vec3(.63,.62,.67),vec3(1.17,1.07,.96),sun);
}
void fragment(){
    ALBEDO=tint;
}
