/* Top-view coffee cup drawn in a WebGL shader.
   coffeeCup(canvas, faceUrl) -> { draw(angle, fill, lit, time) } or null when WebGL is unavailable.
   angle: handle direction in radians, 0 = up, PI = down. fill, lit: 0..1.
   faceUrl: grey image (white = coffee ink) that forms in the cream as the cup fills. */
window.coffeeCup = function (canvas, faceUrl) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
  precision highp float;
  uniform vec2 res;
  uniform float ang, fill, lit, time, hasFace;
  uniform sampler2D face;
  const float S = 1.90;
  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return v; }
  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
  float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }

  const vec3 L = vec3(-.538,-.607,.585);           // light from the top left, y points down

  // handle in its own frame: x across, y outwards
  vec2 handleSpace(vec2 p){ vec2 d=vec2(sin(ang),-cos(ang)); return vec2(dot(p,vec2(-d.y,d.x)), dot(p,d)); }
  float handleWidth(float y){ return .105 + .045*smoothstep(1.05,1.45,y) + .06*smoothstep(1.08,.96,y); }
  float handleSDF(vec2 h){ return box(h-vec2(0.,1.19), vec2(handleWidth(h.y),.32), .11); }

  vec3 glaze(vec3 base, vec3 n, float sp, float spAmt){
    float d = max(dot(n,L),0.);
    vec3 h = normalize(L+vec3(0,0,1));
    float s = pow(max(dot(n,h),0.), sp);
    float sky = .5+.5*(-n.y*.6 - n.x*.4);
    return base*(.46 + .56*d + .12*sky) + vec3(1.,.97,.92)*s*spAmt;
  }

  void main(){
    float px = 2.*S/res.y;
    vec2 p = (gl_FragCoord.xy*2.-res)/res.y*S; p.y = -p.y;
    float r = length(p);
    vec2 e = r>1e-4 ? p/r : vec2(0.,1.);
    vec3 col = vec3(0.); float al = 0.;

    // soft shadow on the table
    vec2 so = vec2(.15,.19);
    float sd = min(length(p-so)-.99, handleSDF(handleSpace(p-so*.8)));
    float shA = .34*(1.-smoothstep(-.18,.34,sd));
    float contact = .28*(1.-smoothstep(-.02,.10,length(p-so*.22)-1.0));
    float a0 = clamp(shA+contact,0.,.6) * (1.-smoothstep(S-.30,S-.02,max(abs(p.x),abs(p.y))));
    col = vec3(.16,.09,.03)*a0; al = a0;

    // golden handle
    vec2 h = handleSpace(p);
    float hs = handleSDF(h);
    if(hs < px){
      vec2 d = vec2(sin(ang),-cos(ang)), c = vec2(-d.y,d.x);
      float w = handleWidth(h.y);
      float nx = clamp(h.x/w,-.97,.97);
      float tip = smoothstep(1.32,1.52,h.y)*.75;
      vec3 n = normalize(vec3(c*nx + d*tip, sqrt(max(1.-nx*nx,.05))));
      vec3 rf = reflect(vec3(0,0,-1), n);
      float band = smoothstep(.0,.55,-rf.x*.6-rf.y*.8);
      vec3 gold = mix(vec3(.38,.24,.06), vec3(.86,.66,.28), clamp(.25+.75*max(dot(n,L),0.),0.,1.));
      gold = mix(gold, vec3(1.,.89,.56), band*.6);
      gold += vec3(1.,.96,.80)*pow(max(dot(n,normalize(L+vec3(0,0,1))),0.),38.)*.95;
      gold *= 1. - .28*smoothstep(-.035,.0,hs);
      // the slot of the handle loop seen from above
      float slot = box(h-vec2(0.,1.24), vec2(.028,.145), .028);
      gold = mix(gold, vec3(.30,.18,.05), (1.-smoothstep(-px,px,slot))*.9);
      gold += vec3(.9,.75,.4)*(1.-smoothstep(0.,.014,abs(slot)))*.22;
      gold *= 1. - .35*(1.-smoothstep(1.0,1.09,h.y));
      float a = 1.-smoothstep(-px,px,hs);
      col = mix(col, gold, a); al = mix(al,1.,a);
    }

    float cupA = 1.-smoothstep(1.-px,1.+px,r);
    if(cupA > 0.){
      vec3 c;
      vec3 porcelain = vec3(.955,.937,.900);
      if(r > .885){                                   // rounded lip with magenta band and gold edge
        float t = clamp((r-.885)/.115,0.,1.);
        float nr = (t*2.-1.)*.93;
        vec3 n = normalize(vec3(e*nr, sqrt(1.-nr*nr)));
        vec3 base = porcelain;
        float band = smoothstep(.22,.29,t)*(1.-smoothstep(.83,.87,t));
        float gold = smoothstep(.85,.89,t);
        float inner = 1.-smoothstep(.06,.11,t);
        base = mix(base, vec3(.60,.045,.29), band);
        base = mix(base, vec3(.80,.60,.24), max(gold, inner*.85));
        c = glaze(base, n, 60., .55+.35*gold);
      } else {                                        // bowl
        float s = clamp((r-.60)/.285,0.,1.);
        float tilt = r<.60 ? r*.10 : mix(.06,1.22,pow(s,1.35));
        vec3 n = vec3(-e*sin(tilt), cos(tilt));
        c = glaze(porcelain*.985, n, 30., .20);
        c *= 1. - .10*exp(-pow((r-.62)/.05,2.));
        float depth = 1.-.75*s;
        float shade = smoothstep(.80,1.02, length(p + normalize(L.xy)*.30*depth));
        c *= 1. - .27*shade;
        // logo printed inside the cup, turns with the handle
        vec2 q = handleSpace(p);
        float ring = abs(length(q)-.315)-.022;
        float ca = abs(atan(q.y,q.x));
        float cee = max(abs(length(q)-.165)-.055, .78-ca);
        c = mix(c, vec3(.60,.045,.29)*.95, 1.-smoothstep(-px,px,ring));
        c = mix(c, vec3(.82,.56,.20), 1.-smoothstep(-px,px,cee));
      }

      // coffee
      float rc = .60*smoothstep(.0,.30,fill) + .255*smoothstep(.22,1.,fill);
      if(fill > .004){
        float edge = rc + .006*(noise(e*5.+time*.6)-.5)*(1.-fill);
        float ca = 1.-smoothstep(edge-px,edge+px,r);
        if(ca > 0.){
          float spin = time*.22 + fill*3.4;
          float twist = 1.15/(r+.42) + spin;
          vec2 q = rot(twist)*p*2.6;
          float w = fbm(q*1.15+3.1);
          float n1 = fbm(q + vec2(w*1.7, -w*1.3));
          float n2 = fbm(rot(twist*.35)*q*1.9 + n1*1.5 + 11.);
          vec3 k = mix(vec3(.40,.195,.055), vec3(.745,.475,.205), smoothstep(.30,.66,n1));
          k = mix(k, vec3(.90,.68,.38), smoothstep(.52,.74,n2)*.85);
          k = mix(k, vec3(.52,.27,.09), smoothstep(.50,.30,n2)*.55);
          // dark espresso pools that close up as the crema forms
          float pool = fbm(rot(twist*.8)*p*1.75 + vec2(n1*.9, 4.7));
          float thr = mix(.44,.84,smoothstep(.15,1.,fill));
          k = mix(k, vec3(.105,.045,.012), smoothstep(thr,thr+.06,pool));
          k = mix(k, vec3(.30,.14,.04), smoothstep(thr-.07,thr,pool)*(1.-smoothstep(thr,thr+.03,pool))*.6);
          // fine foam grain and a cluster of bubbles
          k = mix(k, vec3(.66,.40,.16), .22*smoothstep(.75,1.,fill));
          k *= .93 + .14*noise(rot(twist)*p*46.);
          vec2 bq = rot(spin*.7)*p*17.;
          vec2 id = floor(bq), f = fract(bq)-.5;
          float rnd = hash(id);
          vec2 off = vec2(hash(id+3.1), hash(id+7.7))-.5;
          float br = .09 + .24*hash(id+1.3);
          float cluster = (1.-smoothstep(.10,.34,length(p-vec2(.03,.05))));
          float bd = length(f-off*.45)-br;
          float rv = smoothstep(.60,.97,fill);
          float on = step(.58, rnd)*cluster*(1.-rv);
          k = mix(k, vec3(.93,.76,.50), on*(1.-smoothstep(0.,.06,abs(bd)))*.75);
          k += vec3(1.,.95,.85)*on*(1.-smoothstep(0.,.07,length(f-off*.45+br*.4)))*.65;
          // her portrait forms in the crema: swirled at first, settling as the cup fills
          if(hasFace > .5 && rv > 0.){
            vec2 fp = rot((1.-rv)*(3.2*(1.-r)+1.4))*p;
            fp += (1.-rv)*.22*vec2(fbm(p*3.+time*.2)-.5, fbm(p*3.+7.-time*.2)-.5);
            vec2 uv = fp/.80*.5+.5;
            float inside = 1.-smoothstep(.76,.80,length(fp));
            float ink = texture2D(face, clamp(uv,0.,1.)).r*inside;
            float foamZone = 1.-smoothstep(.66,.83,r);
            k = mix(k, vec3(.90,.76,.55)*(.96+.08*noise(p*30.)), rv*.80*foamZone);
            k = mix(k, vec3(.29,.14,.045), ink*rv*.93);
          }
          // pouring ripples
          float pouring = smoothstep(.0,.10,fill)*(1.-smoothstep(.55,.95,fill));
          k *= 1. + .11*sin(r*48.-time*9.)*pouring*exp(-r*2.2);
          // meniscus, gloss and the shadow of the rim
          float m = smoothstep(edge-.09, edge, r);
          k = mix(k, vec3(.17,.075,.018), m*.72);
          k += vec3(.95,.70,.40)*exp(-pow((r-edge+.014)/.006,2.))*.40*smoothstep(-.2,.9,dot(e,-normalize(L.xy)));
          float shade = smoothstep(edge-.16, edge+.14, length(p + normalize(L.xy)*.13*(1.15-fill)));
          k *= 1. - .30*shade;
          float gl1 = exp(-pow(length((p-vec2(-.30,-.36))*vec2(1.,1.7)*rot(.7))/.17,2.));
          k += vec3(1.,.93,.82)*gl1*.16;
          // haze of steam once the cup is full
          float st = smoothstep(.70,1.,fill);
          float s1 = fbm(vec2(p.x*2.6 + fbm(p*2.+time*.18)*1.4, p.y*1.7 + time*.30));
          k = mix(k, vec3(1.,.97,.93), smoothstep(.56,.84,s1)*.10*st*(1.-smoothstep(.2,.8,r)));
          c = mix(c, k, ca);
        }
      }
      col = mix(col, c, cupA); al = mix(al,1.,cupA);
    }

    // the room is dim until the cup is switched on
    float dim = mix(.46, 1., lit);
    vec3 warm = mix(vec3(1.02,.90,.78), vec3(1.), lit);
    float isCup = max(cupA, 1.-smoothstep(-px,px,hs));
    col *= mix(vec3(1.), dim*warm, isCup);
    gl_FragColor = vec4(col, al);
  }`;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }
  const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ['res', 'ang', 'fill', 'lit', 'time', 'hasFace', 'face'].forEach(n => (U[n] = gl.getUniformLocation(prog, n)));
  gl.uniform1f(U.hasFace, 0);
  if (faceUrl) {
    const tex = gl.createTexture();
    const img = new Image();
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(U.face, 0);
      gl.uniform1f(U.hasFace, 1);
    };
    img.src = faceUrl;
  }

  return {
    draw(angle, fill, lit, time) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U.res, w, h);
      gl.uniform1f(U.ang, angle);
      gl.uniform1f(U.fill, fill);
      gl.uniform1f(U.lit, lit);
      gl.uniform1f(U.time, time % 600);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  };
};
