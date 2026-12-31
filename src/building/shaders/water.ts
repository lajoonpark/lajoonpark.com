/** What the water on a floor mirrors at a point of it, and in `shine` how much of that you see. `pool` is how deep a puddle is there.
    It needs `mirror`, `vR`, `vP`, `bumps`, `surface`, `gloss` and `time` around it. */
export const WATER = `
#ifdef RAIN
/* Rings that spread from where drops fall: one drop at a time in every square, each with its own moment. */
vec2 rings(vec2 p, float size, float pace){
  vec2 q=p/size, cell=floor(q), lean=vec2(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 at=cell+vec2(x,y); float own=hash(at+3.7), life=time*pace+own*17., turn=floor(life), age=life-turn;
    vec2 drop=at+vec2(hash(at+turn*1.31),hash(at.yx+turn*2.17+9.))*.8+.1, d=(q-drop)*size; float r=length(d), far=age*size*.55, w=(r-far)/.05;
    lean+=d/max(r,.01)*w*exp(-w*w)*(1.-age)*(1.-age)*step(.001,r);
  }
  return lean;
}
#endif
vec3 reflected(vec2 p, vec3 T, vec3 B, vec3 N, vec3 V, float pool, out float shine){
  vec2 at=vR.xy/vR.w; float up=max(dot(N,V),0.);
#ifdef GROOVES
  // A record: every point of it is a hundred ridges, so each light is smeared out along the way to the middle.
  vec2 from=vP.xz-grooves.xy; float r=length(from); vec2 dir=from/max(r,.01);
  float in_=smoothstep(grooves.w+.05,grooves.w-.05,r)*smoothstep(grooves.z-.05,grooves.z+.05,r);
  // Between two songs it's smooth. No two are equally long.
  float songs=0.; for(int i=0;i<6;i++){ float gap=mix(grooves.z,grooves.w,(float(i)+.5+.55*(hash(vec2(float(i),4.))-.5))/6.); songs=max(songs,1.-smoothstep(.05,.13,abs(r-gap))); }
  float cut_=in_*(1.-songs), dist=distance(cameraPosition,vP);
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), total=0.; vec3 sum=vec3(0.);
  // How the picture in the mirror moves when the water leans towards the middle, or away from it.
  vec3 right=vec3(V.z,0.,-V.x)/max(length(V.xz),.01); vec2 lean=vec2(dot(vec3(dir.x,0.,dir.y),right),dot(dir,V.xz)/max(length(V.xz),.01));
  for(int i=0;i<48;i++){
    float k=((float(i)+jitter)/48.*2.-1.), w=exp(-k*k*2.6);
    vec3 c=min(textureLod(mirror,at+lean*vec2(1.,-1.)*k*.34*cut_,2.8).rgb,vec3(8.)); float l=max(c.r,c.g)*.4+c.g*.6; sum+=c*(.4+max(l-.22,0.)/max(l,.01)*20.)*w; total+=w;
  }
  float ridge=mix(1.,.8+.2*sin(r*150.),clamp(1.4-dist*.05,0.,1.)*cut_);
  vec2 wobble=(texture(bumps,p/4.+vec2(time*.008,time*.005)).xy-.5)*.05;
  vec3 still=textureLod(mirror,at+wobble*.25,.6).rgb;
  shine=mix(gloss+(1.-gloss)*pow(1.-up,5.),gloss*1.5+(1.-gloss)*pow(1.-up,3.),cut_);
  return mix(still,sum/total*ridge*1.5,cut_);
#elif defined(WAVES)
  // A slow sea. Far away the waves are too small to see one by one, and only stretch what they mirror.
  float t=time*.035, dist=distance(cameraPosition,vP);
  vec2 q=p+vec2(0.,time*.12);
  float a=texture(surface,q/26.+vec2(t*.3,t)).r-.5+.55*(texture(surface,q.yx/9.7-vec2(t,t*.4)).r-.5)+.3*(texture(surface,q/3.9+vec2(t*1.6,-t)).r-.5);
  float b=texture(surface,q/21.+vec2(.41-t,t*.6)).r-.5+.55*(texture(surface,q.yx/8.3+vec2(t*.7,.2-t)).r-.5)+.3*(texture(surface,q/3.3-vec2(t,t*1.8)).r-.5);
  vec2 off=vec2(a*.45,b*1.7)*WAVES;
  float low=clamp(up+(a+b)*.35*WAVES*8.,0.,1.);
  shine=gloss+(1.-gloss)*pow(1.-low,4.);
  return textureLod(mirror,at+off*mix(.6,1.,smoothstep(2.,18.,dist)),.4).rgb;
#else
  vec2 ripple=(texture(bumps,p/5.+vec2(time*.006,time*.004)).xy+texture(bumps,p.yx/3.7-vec2(time*.005,0.)).xy-1.)*.12;
#ifdef RAIN
  float near=smoothstep(45.,8.,distance(cameraPosition,vP));
  ripple+=(rings(p,1.1,.9)+rings(p.yx+7.3,.7,1.2)*.7)*.34*near;
#endif
  shine=gloss+(1.-gloss)*pow(1.-max(dot(normalize(N+T*ripple.x+B*ripple.y),V),0.),5.);
  return textureLod(mirror,at+ripple*.05*RIPPLE,mix(4.2,.6,pool)).rgb;
#endif
}
`;
