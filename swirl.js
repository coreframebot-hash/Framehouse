/* Flowing fabric background for Search and Settings. */
(() => {
  const host=document.querySelector(".swirl-bg");
  if(!host) return;
  const canvas=document.createElement("canvas");
  canvas.className="swirl-canvas";
  canvas.setAttribute("aria-hidden","true");
  const gl=canvas.getContext("webgl",{alpha:false,antialias:false,powerPreference:"low-power"});
  if(!gl) return;
  const vertex=[
    "attribute vec2 position;",
    "void main(){gl_Position=vec4(position,0.0,1.0);}"
  ].join("\n");
  const fragment=[
    "precision highp float;",
    "uniform vec2 resolution;",
    "uniform float clock;",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "float noise(vec2 p){",
    " vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);",
    " return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),",
    " mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);",
    "}",
    "float fbm(vec2 p){",
    " float v=0.,a=.52;mat2 rot=mat2(.80,-.60,.60,.80);",
    " for(int i=0;i<4;i++){v+=a*noise(p);p=rot*p*2.03+vec2(7.1,3.7);a*=.49;}",
    " return v;",
    "}",
    "void main(){",
    " vec2 uv=gl_FragCoord.xy/resolution;",
    " vec2 p=(uv-.5)*vec2(resolution.x/resolution.y,1.)*2.35;",
    " float spin=clock*.055;",
    " p=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*p;",
    " float t=clock*.85;",
    " vec2 q=vec2(fbm(p+vec2(.15*t,-.11*t)),",
    "             fbm(p+vec2(5.2,1.3)+vec2(-.12*t,.14*t)));",
    " vec2 r=vec2(fbm(p+3.7*q+vec2(1.7,9.2)+vec2(.19*t,.09*t)),",
    "             fbm(p+3.7*q+vec2(8.3,2.8)+vec2(-.13*t,.18*t)));",
    " float f=fbm(p+3.5*r+vec2(.03*t,0.));",
    " float fold=.5+.5*sin(12.0*(f*1.65+r.x*.70+p.x*.17-p.y*.12));",
    " float ridge=pow(fold,2.7);",
    " float shade=smoothstep(.18,.83,f);",
    " vec3 dark=vec3(.035,.030,.047);",
    " vec3 indigo=vec3(.16,.12,.23);",
    " vec3 champagne=vec3(.78,.57,.31);",
    " vec3 midnight=vec3(.37,.29,.52);",
    " vec3 color=mix(dark,indigo,shade);",
    " vec3 silk=mix(champagne,midnight,smoothstep(.37,.72,r.y));",
    " color=mix(color,silk,ridge*.92);",
    " color+=vec3(.18,.13,.07)*pow(fold,15.)*.38;",
    " float vignette=1.-.40*dot(uv-.5,uv-.5);",
    " color*=vignette;",
    " color+=(hash(gl_FragCoord.xy)-.5)*.025;",
    " gl_FragColor=vec4(color,1.);",
    "}"
  ].join("\n");
  function compile(type,source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {gl.deleteShader(shader);return null;}
    return shader;
  }
  const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
  if(!vs || !fs) return;
  const program=gl.createProgram();
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,"position");
  gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const resolution=gl.getUniformLocation(program,"resolution"),clock=gl.getUniformLocation(program,"clock");
  let frame=0,elapsed=0,last=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  function resize() {
    // A modest render resolution keeps the background smooth on high-DPI screens.
    const scale=Math.min(1,1100/window.innerWidth);
    const w=Math.max(1,Math.round(window.innerWidth*scale)),h=Math.max(1,Math.round(window.innerHeight*scale));
    if(canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
    gl.uniform2f(resolution,w,h);
  }
  function paint(now) {
    frame=0;
    if(last) elapsed+=Math.min(50,now-last)/1000;
    last=now;resize();gl.uniform1f(clock,elapsed);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    if(!reduced.matches && !document.body.classList.contains("motion-off") && !document.hidden)
      frame=requestAnimationFrame(paint);
  }
  function sync() {
    const visible=["search","settings"].includes(document.body.dataset.page) && !document.hidden;
    if(!visible) {if(frame) cancelAnimationFrame(frame);frame=0;last=0;return;}
    if(!frame) {last=0;frame=requestAnimationFrame(paint);}
  }
  host.append(canvas);host.classList.add("shader-ready");
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:["data-page","class"]});
  document.addEventListener("visibilitychange",sync);
  window.addEventListener("resize",sync);
  reduced.addEventListener("change",sync);
  canvas.addEventListener("webglcontextlost",()=>{
    if(frame) cancelAnimationFrame(frame);
    frame=0;host.classList.remove("shader-ready");canvas.remove();
  });
  sync();
})();
