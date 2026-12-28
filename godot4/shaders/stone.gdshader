shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D rock : source_color, filter_linear_mipmap, repeat_enable;
varying vec3 tint;
varying vec3 local;
varying vec3 face;
void vertex(){
    face=normalize(MODEL_NORMAL_MATRIX*NORMAL);
    float sun=max(0.0,dot(face,vec3(-.443,.595,-.658)));
    float radius=length(MODEL_MATRIX[0].xyz);
    local=(mat3(MODEL_MATRIX)*VERTEX)/clamp(radius*1.52,.62,5.25)+fract(MODEL_MATRIX[3].xyz*.183);
    local.y=-local.y;
    tint=COLOR.rgb*mix(vec3(.66,.61,.61),vec3(1.24,1.12,1.02),sun);
}
void fragment(){
    vec3 a=face*face;
    a*=a;
    a/=max(.01,a.x+a.y+a.z);
    vec3 tex=texture(rock,local.zy).rgb*a.x+texture(rock,local.xz).rgb*a.y+texture(rock,local.xy).rgb*a.z;
    float ridge=tex.r;
    float relief=clamp(dFdx(ridge)*.48-dFdy(ridge)*.72,-.12,.12);
    ALBEDO=tex*tint*(1.0+relief);
}
