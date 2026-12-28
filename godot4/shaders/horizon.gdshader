shader_type sky;
uniform sampler2D ranges : source_color, filter_linear_mipmap, repeat_disable;
void sky(){
    vec3 v=normalize(EYEDIR);
    float u=1.5+atan(v.z,v.x)*.63661977;
    vec2 uv=vec2(1.0-abs(mod(u,2.0)-1.0),1.0-clamp(.157+asin(v.y)*1.36,0.0,1.0));
    vec3 c=texture(ranges,uv).rgb;
    float k=max(dot(v,normalize(vec3(-.54,.51,-.69))),0.0);
    c+=vec3(1.0,.76,.42)*(.25*pow(k,12.0)+.65*pow(k,210.0)+1.9*pow(k,4300.0));
    COLOR=c;
}
