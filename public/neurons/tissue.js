(() => {
  // neuron-scheduling
  async function mapCells(cells, visit) {
    const result = [];
    let sliceStart = performance.now();
    for (const cell of cells) {
      result.push(visit(cell));
      if (performance.now() - sliceStart >= 7) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        sliceStart = performance.now();
      }
    }
    return result;
  }

  // neuron-style
  var pigments = {
    fuchsia: [
      [253, 36, 190],
      [236, 8, 161],
    ],
    orchid: [
      [226, 59, 245],
      [196, 35, 244],
    ],
    violet: [
      [158, 91, 255],
      [133, 61, 243],
    ],
    indigo: [
      [109, 126, 253],
      [64, 102, 237],
    ],
    aqua: [
      [38, 238, 225],
      [0, 185, 189],
    ],
    azure: [
      [58, 196, 248],
      [0, 151, 225],
    ],
    mint: [
      [59, 238, 167],
      [0, 179, 116],
    ],
    emerald: [
      [77, 226, 100],
      [31, 166, 66],
    ],
    lime: [
      [189, 241, 50],
      [125, 178, 6],
    ],
    yellow: [
      [255, 223, 54],
      [236, 177, 2],
    ],
    amber: [
      [255, 160, 53],
      [244, 119, 5],
    ],
    coral: [
      [251, 99, 82],
      [238, 76, 62],
    ],
    carmine: [
      [250, 58, 112],
      [234, 33, 97],
    ],
  };
  var labels = [
    "aqua",
    "fuchsia",
    "yellow",
    "mint",
    "violet",
    "carmine",
    "azure",
    "lime",
    "orchid",
    "amber",
    "indigo",
    "emerald",
    "coral",
    "aqua",
    "fuchsia",
    "violet",
    "orchid",
    "yellow",
  ];
  var landmarks = {
    "864691134918921738": "aqua",
    "864691134886600954": "fuchsia",
    "864691134939989091": "amber",
    "864691134989865338": "lime",
    "864691134941875299": "violet",
    "864691134918238218": "mint",
    "864691134885508858": "yellow",
    "864691134948203260": "carmine",
    "864691134919017994": "emerald",
    "864691134939988067": "azure",
    "864691134941299811": "orchid",
  };
  function cellMaterial(cell) {
    const calibrated = cell.material;
    if (calibrated) return calibrated;
    let hash = 2166136261;
    for (let i = 0; i < cell.id.length; i++) hash = Math.imul(hash ^ cell.id.charCodeAt(i), 16777619);
    const seed = hash >>> 0;
    const landmark = landmarks[cell.id];
    const [dark, light] = pigments[landmark ?? labels[seed % labels.length]];
    const density = ((seed >>> 8) & 255) / 255;
    const strength = landmark ? 1 : 0.73 + 0.25 * density;
    const paper = landmark ? 0 : 0.025 + 0.1 * (1 - density);
    const emission = landmark ? 0.86 : density > 0.53 ? 0.17 + 0.46 * density ** 3 : 0;
    const pigment = [dark[0] * strength, dark[1] * strength, dark[2] * strength];
    const lightPigment = [
      light[0] + (255 - light[0]) * paper,
      light[1] + (255 - light[1]) * paper,
      light[2] + (255 - light[2]) * paper,
    ];
    return { pigment, lightPigment, emission };
  }
  function focalGlow(cell) {
    const guide = cell.signals.reduce((best, route) => (route.length > best.length ? route : best), []);
    const distal = guide[Math.floor(guide.length * 0.66)] ?? cell.soma;
    const sites = [
      [cell.soma, 10, 0.96],
      [distal, 9, 0.78],
    ];
    if (guide.length > 2) sites.push([guide[Math.floor(guide.length * 0.33)], 7, 0.58]);
    return { distal, sites };
  }
  function neuriteRadius(width) {
    return Math.max(0.13, width * 0.5);
  }
  function endpointRadii(branch) {
    if (branch.radii) return branch.radii.map((r) => Math.max(0.11, r));
    const radius = neuriteRadius(branch.width);
    return branch.points.map((_, i) => radius * (1.06 - (0.16 * i) / Math.max(1, branch.points.length - 1)));
  }
  function somaAxes(cell) {
    const directions = [];
    let dominant = { x: 0, y: -1, z: 0 },
      largest = 0;
    for (const branch of cell.branches) {
      const p = branch.points[0];
      if (Math.hypot(p.x - cell.soma.x, p.y - cell.soma.y, p.z - cell.soma.z) > 1.5) continue;
      const q =
        branch.points.find(
          (point) => Math.hypot(point.x - p.x, point.y - p.y, point.z - p.z) > cell.radius * 1.5,
        ) ?? branch.points[branch.points.length - 1];
      const length = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
      if (length < 0.01) continue;
      const d = {
        x: (q.x - p.x) / length,
        y: (q.y - p.y) / length,
        z: (q.z - p.z) / length,
        weight: (branch.radii?.[1] ?? neuriteRadius(branch.width)) ** 2,
      };
      directions.push(d);
      if (d.weight > largest) {
        largest = d.weight;
        dominant = d;
      }
    }
    let axis = dominant;
    for (let i = 0; i < 7; i++) {
      let x = 0,
        y = 0,
        z = 0;
      for (const d of directions) {
        const v = (d.x * axis.x + d.y * axis.y + d.z * axis.z) * d.weight;
        x += v * d.x;
        y += v * d.y;
        z += v * d.z;
      }
      const norm = Math.hypot(x, y, z);
      if (norm < 1e-3) break;
      axis = { x: x / norm, y: y / norm, z: z / norm };
    }
    const total = directions.reduce((s, d) => s + d.weight, 0);
    const concentration =
      directions.reduce((s, d) => s + d.weight * (d.x * axis.x + d.y * axis.y + d.z * axis.z) ** 2, 0) /
      Math.max(1e-3, total);
    return { axis, elongation: 1 + Math.max(0, concentration - 0.33) * 0.62 };
  }

  // neuron-gl
  var vertexSource = `#version 300 es
precision highp float;
layout(location=0) in vec3 startPoint;
layout(location=1) in vec3 endPoint;
layout(location=2) in vec2 packedPigments;
layout(location=3) in vec2 radii;
layout(location=4) in vec2 corner;
layout(location=5) in float cellIndex;
uniform int isolateId;
uniform vec3 cameraPivot;
uniform vec4 rotation;
uniform vec2 cameraRoll;
uniform vec2 viewport;
uniform vec4 view;
uniform bool soma;
uniform bool membrane;
uniform bool glowPass;
uniform bool lightTheme;
out vec3 surfaceNormal;
out float surfaceDepth;
out vec2 local;
flat out vec2 depths;
flat out vec2 worldRadius;
flat out vec2 screenRadius;
flat out vec3 tangent;
flat out vec3 color;
flat out float focal;
flat out float span;
vec3 rotatePoint(vec3 p) {
  float depth = rotation.x*p.z - rotation.y*p.x;
  float x=rotation.x*p.x+rotation.y*p.z;
  float y=rotation.z*p.y-rotation.w*depth;
  return vec3(cameraRoll.x*x-cameraRoll.y*y, cameraRoll.y*x+cameraRoll.x*y,
              rotation.z*depth+rotation.w*p.y);
}
float projectionScale(float z) { return .98*view.x/(1.-z/800.); }
void main() {
  if (isolateId >= 0 && int(cellIndex + .5) != isolateId) { gl_Position=vec4(3.,3.,3.,1.); return; }
  vec3 a = rotatePoint(startPoint-cameraPivot);
  uint bits = uint(lightTheme ? packedPigments.y : packedPigments.x);
  color = vec3(float((bits>>14u)&127u),float((bits>>7u)&127u),float(bits&127u))/127.;
  focal = float(bits>>21u)/7.;
  if (membrane) {
    vec2 pixel = a.xy*projectionScale(a.z) + vec2(320.,202.5)*view.x + view.yz;
    vec2 normalized = pixel/viewport*vec2(2.,-2.) + vec2(-1.,1.);
    float w = 1.-a.z/800.;
    gl_Position = vec4(normalized*w,-a.z*w/900.,w);
    surfaceNormal = rotatePoint(endPoint);
    surfaceDepth = a.z;
    return;
  }
  vec3 b = rotatePoint(endPoint-cameraPivot);
  vec2 delta = b.xy*projectionScale(b.z)-a.xy*projectionScale(a.z);
  span = soma ? 0. : length(delta);
  vec2 direction = span < .0001 ? vec2(1.,0.) : delta/span;
  vec2 across = vec2(-direction.y,direction.x);
  vec3 axis = b-a;
  tangent = axis/max(length(axis),.0001);
  depths = vec2(a.z,b.z);
  worldRadius = soma ? radii : radii*view.w;
  screenRadius = worldRadius*vec2(projectionScale(a.z),projectionScale(b.z));
  if(!soma) {
    // Keep the smallest axonal filaments fine; make the contour of thicker
    // measured structures visible at the scale of the full volume.
    screenRadius *= 1.04 + .34*smoothstep(vec2(.23),vec2(.64),worldRadius);
  }
  float pad = (soma ? screenRadius.x*max(1.,radii.y)*1.28 :
                      max(screenRadius.x,screenRadius.y)) + 2.;
  if (glowPass) {
    if (soma) pad = 4.4*screenRadius.x+1.;
    else pad += 21.*projectionScale(max(depths.x,depths.y));
  }
  local = vec2(corner.x < 0. ? -pad : span+pad, corner.y*pad);
  vec2 pixel = a.xy*projectionScale(a.z) + vec2(320.,202.5)*view.x + view.yz
               + direction*local.x + across*local.y;
  gl_Position = vec4(pixel/viewport*vec2(2.,-2.)+vec2(-1.,1.), 0., 1.);
}`;
  var fragmentSource = `#version 300 es
precision highp float;
in vec2 local;
in vec3 surfaceNormal;
in float surfaceDepth;
flat in vec2 depths;
flat in vec2 worldRadius;
flat in vec2 screenRadius;
flat in vec3 tangent;
flat in vec3 color;
flat in float focal;
flat in float span;
uniform bool soma;
uniform bool fringe;
uniform vec4 view;
uniform bool membrane;
uniform bool glowPass;
uniform bool lightTheme;
uniform float glowStrength;
uniform float fogDepth;
out vec4 pixel;
const vec3 field = vec3(0.);
const vec3 key = vec3(-.49,-.62,.61);
// Integrating the optical footprint along a projected cable avoids artificial
// beads where consecutive segments meet. Nearby physical branches still add.
float cableScatter(float sigma,float radius,float scale) {
  float along=local.x/scale;
  float lengthWorld=span/scale;
  float reach=2.2*sigma;
  float endFalloff=smoothstep(-reach,reach,along)-
                   smoothstep(-reach,reach,along-lengthWorld);
  float radial=max(0.,abs(local.y)/scale-radius)/sigma;
  return endFalloff*exp(-.5*radial*radial);
}
void main() {
  float coverage = 1.;
  float surfaceZ;
  vec3 n;
  if (glowPass) {
    float along = clamp(local.x/max(.0001,span),0.,1.);
    float z = mix(depths.x,depths.y,along);
    float scale = view.x*.98/(1.-z/800.);
    vec2 radial = vec2(local.x-clamp(local.x,0.,span),local.y);
    float d = length(radial)/scale;
    float r = mix(worldRadius.x,worldRadius.y,along);
    float atmosphere = .60+.40*smoothstep(-125.,120.,z*fogDepth);
    float strength;
    if (soma) {
      float q = d/max(.001,r);
      strength = atmosphere*(.44*exp(-.36*q*q)+.12*exp(-.095*q*q));
    } else {
      strength = atmosphere*(.38*cableScatter(.82,r,scale)+
                             .28*cableScatter(3.75,r,scale)+
                             .085*cableScatter(7.3,r,scale));
    }
    vec3 spill = (lightTheme ? (vec3(1.)-color)*strength*.43 : color*strength*.66)*glowStrength;
    if (lightTheme) {
      // Multiple different labels should leave a luminous paper channel
      // instead of building a neutral brown or gray stain at crossings.
      float neutralAmount=min(min(spill.r,spill.g),spill.b);
      spill=(spill-neutralAmount)*1.15+.38*neutralAmount;
    }
    if (max(max(spill.r,spill.g),spill.b) < .004) discard;
    gl_FragDepth = clamp(.5-(soma ? z : z+r)/1800.,0.,1.);
    pixel = vec4(lightTheme ? vec3(1.)-spill : spill,1.);
    return;
  }
  if (membrane) {
    surfaceZ = surfaceDepth;
    n = normalize(surfaceNormal);
    // A crop can expose the back of a proximal process. Both sides are visible.
    if (n.z < 0.) n = -n;
  } else if (soma) {
    vec2 p = local/max(screenRadius.x,.001);
    float longitudinal = dot(p,tangent.xy);
    // A gentle narrowing toward the main process follows each cell's own axis.
    float neck = smoothstep(-.72,.98,longitudinal);
    float lateral = dot(p,vec2(-tangent.y,tangent.x));
    float asymmetry = .045*clamp(lateral,-1.,1.) * (1.-neck);
    float minor = mix(.99,.65,neck) + asymmetry;
    float major = worldRadius.y*mix(.96,1.13,neck);
    float inverseMinor = 1./(minor*minor);
    float offset = 1./(major*major)-inverseMinor;
    // Intersect an orthographic view ray with the fitted ellipsoid. Pixels just
    // beyond the silhouette are retained only for analytic edge antialiasing.
    float A = inverseMinor+offset*tangent.z*tangent.z;
    float B = offset*longitudinal*tangent.z;
    float C = inverseMinor*dot(p,p)+offset*longitudinal*longitudinal-1.;
    float footprint = sqrt(max(0.,1.+C-B*B/A));
    float edgePixels = max(fwidth(footprint),.001);
    coverage = clamp(.5+(1.-footprint)/edgePixels,0.,1.);
    if (coverage < .008 || ((coverage < .88) != fringe)) discard;
    float root = (-B+sqrt(max(0.,B*B-A*C)))/A;
    vec3 samplePoint = vec3(p,root);
    n = normalize(samplePoint*inverseMinor+tangent*(offset*dot(samplePoint,tangent)));
    surfaceZ = depths.x + root*worldRadius.x;
  } else {
    float along = clamp(local.x/max(span,.0001),0.,1.);
    float radius = max(.001,mix(screenRadius.x,screenRadius.y,along));
    float world = mix(worldRadius.x,worldRadius.y,along);
    vec2 radial = vec2(local.x-clamp(local.x,0.,span),local.y);
    float dist = length(radial);
    float center = mix(depths.x,depths.y,along);
    float defocus = 1.-smoothstep(-135.,80.,center*fogDepth);
    float aperture = 1.+(focal < .01 ? 2.40 : 1.38)*defocus;
    coverage = clamp((radius+.5*aperture-dist)/aperture,0.,1.)
             - clamp((.5*aperture-radius-dist)/aperture,0.,1.);
    if (coverage < .008 || ((coverage < .88) != fringe)) discard;
    float incline = length(tangent.xy);
    vec2 dir = incline < .0001 ? vec2(1.,0.) : tangent.xy/incline;
    vec3 across = vec3(-dir.y,dir.x,0.);
    float front = sqrt(max(0.,1.-dot(radial,radial)/(radius*radius)));
    if (local.x < 0. || local.x > span || span < .001) {
      n = normalize(across*radial.y/radius + vec3(dir*radial.x/radius,front));
      surfaceZ = center+world*front;
    } else {
      vec3 face = vec3(-dir*tangent.z,incline);
      n = normalize(across*clamp(radial.y/radius,-1.,1.)+face*front);
      surfaceZ = center + world*front/max(.4,incline);
    }
  }
  gl_FragDepth = clamp(.5-surfaceZ/1800.,0.,1.);
  float diffuse = clamp(.13+.87*dot(n,key),0.,1.);
  float lighting = .53+.55*diffuse;
  float transmittance = clamp(exp(-.0049*max(0.,110.-surfaceZ*fogDepth)),.25,.995);
  vec3 lit = color*lighting;
  vec3 matte = field;
  if (lightTheme) {
    matte = vec3(1.);
    float peakPigment=max(max(color.r,color.g),color.b);
    vec3 illuminated=color*(.97/max(peakPigment,.58));
    lit = mix(color*.93,illuminated,.26+.69*diffuse);
    transmittance = .40+.58*smoothstep(-130.,150.,surfaceZ*fogDepth);
  }
  // The material's key light affects actual membrane and thicker proximal
  // cables. The fine background arbors retain their own measured caliber.
  float wide = (soma || membrane) ? 1. : smoothstep(.32,.82,max(worldRadius.x,worldRadius.y));
  float incident = max(0.,.46*n.z+.54*dot(n,key));
  float emphasis = focal*wide*(.43+.57*incident);
  vec3 highlight = mix(color,lightTheme ? vec3(1.) : vec3(1.,.95,.85),.30);
  if (lightTheme) highlight = color/max(.54,max(max(color.r,color.g),color.b));
  lit = mix(lit,highlight,emphasis*(lightTheme ? .26 : .79));
  transmittance = mix(transmittance,1.,emphasis*.68);
  if(membrane) {
    // Normal variation comes from the measured triangles. Accentuate surface
    // folds and light the exposed shoulders of a process where it tapers.
    float fold = clamp((1.-length(surfaceNormal))*.86,0.,.19);
    float shoulder = (1.-abs(n.z))*(.47+.53*diffuse);
    lit = mix(lit*(1.-fold),color+(1.-color)*.16,.19*shoulder);
  }
  if (!soma && !membrane && focal < .01) {
    transmittance *= .60+.40*smoothstep(-115.,130.,surfaceZ*fogDepth);
  }
  pixel = vec4(mix(matte,lit,transmittance),fringe ? coverage : 1.);
}`;
  var opticalVertex = `#version 300 es
precision highp float;
layout(location=4) in vec2 corner;
out vec2 uv;
void main() { uv=corner*.5+.5; gl_Position=vec4(corner,0.,1.); }
`;
  var opticalFragment = `#version 300 es
precision highp float;
uniform sampler2D tissue;
uniform bool lightTheme;
uniform float pixelScale;
in vec2 uv;
out vec4 pixel;
vec3 exposure(vec2 at,float lod) {
  vec3 c=textureLod(tissue,at,lod).rgb;
  return lightTheme ? vec3(1.)-c : c;
}
vec3 neighborhood(vec2 texel,float radius,float lod) {
  vec2 d=texel*radius;
  return .40*exposure(uv,lod) + .15*(
    exposure(uv+vec2(d.x,0.),lod)+exposure(uv-vec2(d.x,0.),lod)
   +exposure(uv+vec2(0.,d.y),lod)+exposure(uv-vec2(0.,d.y),lod));
}
void main(){
  vec2 texel=1./vec2(textureSize(tissue,0));
  float deviceScale=clamp(pixelScale,.8,2.7);
  float levels=log2(deviceScale);
  vec3 crisp=exposure(uv,0.);
  vec3 skin=neighborhood(texel,.70*deviceScale,.55+levels);
  vec3 near=neighborhood(texel,1.9*deviceScale,1.50+levels);
  vec3 wide=neighborhood(texel,7.5*deviceScale,3.05+levels);
  // Preserve light in total while moving it out of sharp cable cores.
  // The wider kernels scatter pigment already present in the tissue.
  vec3 weights=lightTheme ? vec3(.49,.20,.18) : vec3(.42,.24,.27);
  vec3 radiance=crisp*weights.x+skin*weights.y+near*weights.z+
                wide*(lightTheme ? .17 : .20);
  float peak=max(max(radiance.r,radiance.g),radiance.b);
  float retained=lightTheme ? .92 : mix(.747,.874,smoothstep(.055,.53,peak));
  radiance*=retained*(1.-.075*smoothstep(.62,1.,peak));
  radiance=max(vec3(0.),mix(vec3(dot(radiance,vec3(.2126,.7152,.0722))),radiance,1.065));
  if (lightTheme) {
    // Separate neutral attenuation from the chromatic pigment carried by a
    // fiber. Keep paper highlights bright while retaining colored edges.
    float neutralAmount=min(min(radiance.r,radiance.g),radiance.b);
    vec3 dye=radiance-neutralAmount;
    radiance=neutralAmount*.73+dye*1.25;
    vec3 shoulder=max(radiance-.90,0.);
    radiance=min(radiance,.90)+shoulder/(1.+12.*shoulder);
  }
  pixel=vec4(lightTheme ? vec3(1.)-radiance : radiance,1.);
}`;
  function tissueOptics(gl, corners, program) {
    const framebuffer = gl.createFramebuffer(),
      depth = gl.createRenderbuffer();
    const texture = gl.createTexture(),
      quad = gl.createVertexArray();
    function dispose() {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteRenderbuffer(depth);
      gl.deleteTexture(texture);
      gl.deleteVertexArray(quad);
      gl.deleteProgram(program);
    }
    if (!texture || !depth || !framebuffer || !quad) {
      dispose();
      return null;
    }
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    const themed = gl.getUniformLocation(program, "lightTheme");
    const pixelScale = gl.getUniformLocation(program, "pixelScale");
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, "tissue"), 0);
    let width = 0,
      height = 0,
      ready = false;
    return {
      dispose,
      begin(w, h) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        if (w !== width || h !== height) {
          width = w;
          height = h;
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
          gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
          ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        }
        if (!ready) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      },
      present(light, scale) {
        if (!ready) return;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.useProgram(program);
        gl.uniform1i(themed, light ? 1 : 0);
        gl.uniform1f(pixelScale, scale);
        gl.bindVertexArray(quad);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
    };
  }
  function softenContour(points) {
    return points.map((p, index) => {
      if (index === 0 || index === points.length - 1) return p;
      const a = points[index - 1],
        b = points[index + 1];
      const da = Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z);
      const db = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
      if (!da || !db) return p;
      const step = 0.24 * Math.min(da, db);
      const dx = step * ((a.x - p.x) / da + (b.x - p.x) / db);
      const dy = step * ((a.y - p.y) / da + (b.y - p.y) / db);
      const dz = step * ((a.z - p.z) / da + (b.z - p.z) / db);
      const ratio = Math.min(1, 0.72 / (Math.hypot(dx, dy, dz) || 1));
      return { x: p.x + dx * ratio, y: p.y + dy * ratio, z: p.z + dz * ratio };
    });
  }
  function packPigments(dark, light, amount = 1, focal = 0) {
    function pack(rgb, matte) {
      const channel = (i) =>
        Math.max(0, Math.min(127, Math.round(((matte + (rgb[i] - matte) * amount) * 127) / 255)));
      const emphasis = Math.round(Math.max(0, Math.min(1, focal)) * 7);
      return (emphasis << 21) | (channel(0) << 14) | (channel(1) << 7) | channel(2);
    }
    return [pack(dark, 0), pack(light, 255)];
  }
  function appendSurface(cell, surface, pigment, mesh, cellIndex) {
    const { positions, indices } = surface;
    const normals = new Float32Array(positions.length);
    const base = mesh.vertexOffset / 9;
    let vertexOffset = mesh.vertexOffset, indexOffset = mesh.indexOffset;
    const packed = mesh.vertices, triangles = mesh.indices;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3,
        b = indices[i + 1] * 3,
        c = indices[i + 2] * 3;
      const bx = positions[b] - positions[a],
        by = positions[b + 1] - positions[a + 1],
        bz = positions[b + 2] - positions[a + 2];
      const cx = positions[c] - positions[a],
        cy = positions[c + 1] - positions[a + 1],
        cz = positions[c + 2] - positions[a + 2];
      const nx = by * cz - bz * cy,
        ny = bz * cx - bx * cz,
        nz = bx * cy - by * cx;
      for (const offset of [a, b, c]) {
        normals[offset] += nx;
        normals[offset + 1] += ny;
        normals[offset + 2] += nz;
      }
      triangles[indexOffset++] = base + indices[i];
      triangles[indexOffset++] = base + indices[i + 1];
      triangles[indexOffset++] = base + indices[i + 2];
    }
    for (let i = 0; i < positions.length; i += 3) {
      const magnitude = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
      packed[vertexOffset++] = cell.soma.x + positions[i];
      packed[vertexOffset++] = cell.soma.y + positions[i + 1];
      packed[vertexOffset++] = cell.soma.z + positions[i + 2];
      packed[vertexOffset++] = normals[i] / magnitude;
      packed[vertexOffset++] = normals[i + 1] / magnitude;
      packed[vertexOffset++] = normals[i + 2] / magnitude;
      packed[vertexOffset++] = pigment[0];
      packed[vertexOffset++] = pigment[1];
      packed[vertexOffset++] = cellIndex;
    }
    mesh.vertexOffset = vertexOffset;
    mesh.indexOffset = indexOffset;
  }

  function prepareNeuronGL(canvas, hardwareOnly = false) {
    let candidate;
    try {
      candidate = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: true,
        stencil: false,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: hardwareOnly,
        preserveDrawingBuffer: false,
      });
    } catch {
      return null;
    }
    if (!candidate) return null;
    const gl = candidate;
    // CPU-backed WebGL can take seconds to shade even one frame. The homepage
    // already has a Canvas renderer that uses these same reconstructions.
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "";
    const software = /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(renderer);
    if (hardwareOnly && software) return null;
    function compile(type, source) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    }
    function link(vertex, fragment) {
      const vert = compile(gl.VERTEX_SHADER, vertex), frag = compile(gl.FRAGMENT_SHADER, fragment);
      const program = vert && frag ? gl.createProgram() : null;
      if (program) {
        gl.attachShader(program, vert);
        gl.attachShader(program, frag);
        gl.linkProgram(program);
      }
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      return program;
    }
    // Submit both programs before checking their status. The driver can compile
    // while the cohort downloads and the CPU builds geometry, even without KHR.
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const programs = [link(vertexSource, fragmentSource), link(opticalVertex, opticalFragment)];
    gl.flush();
    return { gl, programs, parallel, software };
  }

  async function initNeuronGL(canvas, cells, prepared = prepareNeuronGL(canvas)) {
    if (!prepared) return null;
    const { gl, programs, parallel } = prepared;
    const sorted = cells.slice().sort((a, b) => a.soma.z - b.soma.z);
    const cellIndices = new Map(cells.map((c, i) => [c.id, i]));
    let currentCell = 0;
    const fibers = [];
    const somas = [];
    const luminousFibers = [];
    const glowSites = [];
    let vertexCount = 0, indexCount = 0;
    for (const { surface } of cells) {
      if (!surface?.indices.length) continue;
      vertexCount += surface.positions.length / 3;
      indexCount += surface.indices.length;
    }
    const geometry = {
      vertices: new Float32Array(vertexCount * 9), indices: new Uint32Array(indexCount),
      vertexOffset: 0, indexOffset: 0,
    };
    function append(out, a, b, pigment, radiusA, radiusB) {
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, pigment[0], pigment[1], radiusA, radiusB, currentCell);
    }
    await mapCells(sorted, (cell) => {
      currentCell = cellIndices.get(cell.id);
      const material = cellMaterial(cell);
      const pigment = packPigments(
        material.pigment,
        material.lightPigment,
        1,
        0.68 + 0.32 * material.emission,
      );
      const distalPigment = packPigments(material.pigment, material.lightPigment, 0.91, 0.25);
      const intermediatePigment = packPigments(
        material.pigment,
        material.lightPigment,
        0.98,
        0.5 + 0.16 * material.emission,
      );
      const axonPigment = packPigments(material.pigment, material.lightPigment, 0.46);
      const glowRegion = material.emission > 0 ? focalGlow(cell) : null;
      const distal = glowRegion?.distal ?? cell.soma;
      if (glowRegion) {
        for (const [point, radius, intensity] of glowRegion.sites) {
          const glowColor = packPigments(
            material.pigment,
            material.lightPigment,
            material.emission * intensity,
          );
          append(glowSites, point, point, glowColor, radius, 1);
        }
      }
      const surface = cell.surface;
      if (surface?.indices.length) {
        appendSurface(cell, surface, pigment, geometry, currentCell);
      } else {
        const { axis, elongation } = somaAxes(cell);
        const pivot = cell.soma;
        append(
          somas,
          pivot,
          { x: pivot.x + axis.x, y: pivot.y + axis.y, z: pivot.z + axis.z },
          pigment,
          cell.radius,
          elongation,
        );
      }
      for (const branch of cell.branches) {
        const samples = endpointRadii(branch),
          points2 = softenContour(branch.points);
        for (let i = 1; i < points2.length; i++) {
          const a = points2[i - 1],
            b = points2[i];
          if (a.x === b.x && a.y === b.y && a.z === b.z) continue;
          const x = (a.x + b.x) * 0.5,
            y = (a.y + b.y) * 0.5,
            z = (a.z + b.z) * 0.5;
          const ds = (x - cell.soma.x) ** 2 + (y - cell.soma.y) ** 2 + (z - cell.soma.z) ** 2;
          const fiberPigment = branch.axon
            ? axonPigment
            : ds < 22 ** 2
              ? pigment
              : ds < 69 ** 2
                ? intermediatePigment
                : distalPigment;
          append(fibers, a, b, fiberPigment, samples[i - 1], samples[i]);
          if (material.emission <= 0 || branch.axon) continue;
          const dd = (x - distal.x) ** 2 + (y - distal.y) ** 2 + (z - distal.z) ** 2;
          const concentration = Math.max(0.86 * Math.exp(-ds / 2600), Math.exp(-dd / 1350));
          const weight = Math.min(1, 0.52 + 0.6 * Math.max(samples[i - 1], samples[i]));
          const emission = material.emission * concentration * weight;
          if (emission > 0.045) {
            const lit = packPigments(material.pigment, material.lightPigment, emission);
            append(luminousFibers, a, b, lit, samples[i - 1], samples[i]);
          }
        }
      }
    });
    if (parallel) {
      const pending = p => p && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR);
      while (!gl.isContextLost() && programs.some(pending)) {
        await new Promise(resolve => setTimeout(resolve, 16));
      }
    }
    const [program, opticalProgram] = programs.map(p => {
      if (!p || gl.getProgramParameter(p, gl.LINK_STATUS)) return p;
      gl.deleteProgram(p);
      return null;
    });
    if (!program || gl.isContextLost()) {
      gl.deleteProgram(program);
      gl.deleteProgram(opticalProgram);
      return null;
    }
    const corners = gl.createBuffer();
    if (!corners) {
      gl.deleteProgram(program);
      gl.deleteProgram(opticalProgram);
      return null;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    function upload(data, instanced = true) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      if (!vao || !buffer) {
        gl.deleteBuffer(buffer);
        gl.deleteVertexArray(vao);
        return null;
      }
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), gl.STATIC_DRAW);
      for (let i = 0; i < (instanced ? 4 : 3); i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(
          i,
          i >= 2 ? 2 : 3,
          gl.FLOAT,
          false,
          instanced ? 44 : 36,
          i === 3 ? 32 : i * 12,
        );
        gl.vertexAttribDivisor(i, instanced ? 1 : 0);
      }
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 1, gl.FLOAT, false, instanced ? 44 : 36, instanced ? 40 : 32);
      gl.vertexAttribDivisor(5, instanced ? 1 : 0);
      if (instanced) {
        gl.bindBuffer(gl.ARRAY_BUFFER, corners);
        gl.enableVertexAttribArray(4);
        gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 0, 0);
      }
      gl.bindVertexArray(null);
      return { vao, buffer };
    }
    const lines = upload(fibers),
      points = upload(somas);
    const mesh = indexCount ? upload(geometry.vertices, false) : null;
    const elementBuffer = mesh ? gl.createBuffer() : null;
    if (mesh && elementBuffer) {
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    const lightLayer = luminousFibers.length ? upload(luminousFibers) : null;
    const lightCount = luminousFibers.length / 11;
    const clouds = glowSites.length ? upload(glowSites) : null;
    const cloudCount = glowSites.length / 11;
    const optics = opticalProgram ? tissueOptics(gl, corners, opticalProgram) : null;
    let lastFrame = null;
    function dispose() {
      gl.deleteSync(lastFrame);
      optics?.dispose();
      gl.deleteBuffer(corners);
      gl.deleteBuffer(elementBuffer);
      for (const layer of [lines, points, mesh, lightLayer, clouds]) {
        if (layer) {
          gl.deleteVertexArray(layer.vao);
          gl.deleteBuffer(layer.buffer);
        }
      }
      gl.deleteProgram(program);
    }
    if (
      !lines ||
      !points ||
      (indexCount && !elementBuffer) ||
      (lightCount && !lightLayer) ||
      (cloudCount && !clouds) ||
      gl.getError() !== gl.NO_ERROR
    ) {
      dispose();
      return null;
    }
    const fiberCount = fibers.length / 11,
      somaCount = somas.length / 11;
    const glowStrength = gl.getUniformLocation(program, "glowStrength");
    const fogDepth = gl.getUniformLocation(program, "fogDepth");
    const isolateId = gl.getUniformLocation(program, "isolateId");
    const cameraPivot = gl.getUniformLocation(program, "cameraPivot");
    const view = gl.getUniformLocation(program, "view");
    const viewport = gl.getUniformLocation(program, "viewport");
    const rotation = gl.getUniformLocation(program, "rotation");
    const cameraRoll = gl.getUniformLocation(program, "cameraRoll");
    const soma = gl.getUniformLocation(program, "soma");
    const fringe = gl.getUniformLocation(program, "fringe");
    const membrane = gl.getUniformLocation(program, "membrane");
    const glow = gl.getUniformLocation(program, "glowPass");
    const lightTheme = gl.getUniformLocation(program, "lightTheme");
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearDepth(1);
    function drawSurfaces() {
      gl.bindVertexArray(lines.vao);
      gl.uniform1i(soma, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fiberCount);
      if (somaCount) {
        gl.bindVertexArray(points.vao);
        gl.uniform1i(soma, 1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, somaCount);
      }
    }
    return {
      dispose,
      readyToDraw() {
        return !lastFrame || gl.clientWaitSync(lastFrame, 0, 0) !== gl.TIMEOUT_EXPIRED;
      },
      draw(
        yaw,
        pitch,
        scale,
        offsetX,
        offsetY,
        fiberScale,
        light = false,
        pivot = [0, 0, 0],
        isolate = -1,
        emissionScale = 1,
        fogScale = 1,
        separationValue = 0,
        roll = 0,
      ) {
        const matte = light ? 1 : 0;
        optics?.begin(canvas.width, canvas.height);
        gl.useProgram(program);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.uniform1i(lightTheme, matte);
        gl.uniform1i(isolateId, isolate);
        gl.uniform1f(glowStrength, emissionScale);
        gl.uniform1f(fogDepth, fogScale);
        gl.uniform3f(cameraPivot, pivot[0], pivot[1], pivot[2]);
        gl.clearColor(matte, matte, matte, 1);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(viewport, canvas.width, canvas.height);
        gl.uniform4f(rotation, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
        gl.uniform2f(cameraRoll, Math.cos(roll), Math.sin(roll));
        gl.uniform4f(view, scale, offsetX, offsetY, fiberScale);
        gl.uniform1i(fringe, 0);
        if (mesh) {
          gl.uniform1i(membrane, 1);
          gl.bindVertexArray(mesh.vao);
          gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_INT, 0);
          gl.uniform1i(membrane, 0);
        }
        drawSurfaces();
        gl.depthMask(false);
        gl.uniform1i(fringe, 1);
        drawSurfaces();
        if (clouds || lightLayer) {
          gl.blendFunc(light ? gl.ZERO : gl.ONE, light ? gl.SRC_COLOR : gl.ONE_MINUS_SRC_COLOR);
          gl.uniform1i(glow, 1);
          if (clouds) {
            gl.uniform1i(soma, 1);
            gl.bindVertexArray(clouds.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cloudCount);
          }
          if (lightLayer) {
            gl.uniform1i(soma, 0);
            gl.bindVertexArray(lightLayer.vao);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lightCount);
          }
          gl.uniform1i(glow, 0);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
        optics?.present(light, scale);
        const firstDraw = !lastFrame;
        gl.deleteSync(lastFrame);
        lastFrame = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (firstDraw) gl.flush();
      },
    };
  }

  // neuron-wave
  var pulseTravelRate = 0.595;
  function between(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  }
  function traceArbor(n, stimulus) {
    const distance = new Float64Array(n.incident.length).fill(Infinity);
    const queue = [];
    function offer(node, time) {
      if (time >= distance[node]) return;
      distance[node] = time;
      queue.push(node);
    }
    let origin;
    if ("node" in stimulus) {
      offer(stimulus.node, 0);
      origin = n.points[stimulus.node];
    } else {
      const e = n.edges[stimulus.edge];
      offer(e.a, stimulus.fraction * e.length);
      offer(e.b, (1 - stimulus.fraction) * e.length);
      origin = between(n.points[e.a], n.points[e.b], stimulus.fraction);
    }
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      for (const id of n.incident[node]) {
        const e = n.edges[id];
        offer(e.a === node ? e.b : e.a, distance[node] + e.length);
      }
    }
    const bands = [];
    let extent = 0,
      longest = 0;
    for (let id = 0; id < n.edges.length; id++) {
      let add = function (from, to, start) {
          const span = Math.abs(to - from) * e.length;
          if (span < 1e-7) return;
          const end = start + span;
          extent = Math.max(extent, end);
          longest = Math.max(longest, span);
          bands.push({ a: e.a, b: e.b, from, to, start, end });
        },
        interval = function (lo, hi, left, right) {
          const meet = Math.max(lo, Math.min(hi, (lo + hi + (right - left) / e.length) / 2));
          add(lo, meet, left);
          add(hi, meet, right);
        };
      const e = n.edges[id],
        da = distance[e.a],
        db = distance[e.b];
      if (!Number.isFinite(da)) continue;
      if ("edge" in stimulus && stimulus.edge === id) {
        interval(0, stimulus.fraction, da, 0);
        interval(stimulus.fraction, 1, 0, db);
      } else {
        interval(0, 1, da, db);
      }
    }
    bands.sort((a, b) => a.start - b.start);
    return { bands, distance, origin, extent, longest, speed: pulseTravelRate * Math.max(145, extent / 1.9) };
  }
  function nextCharge(previous, interval) {
    return 1 + previous * Math.exp(-interval / 1.15);
  }

  // soma-sprite
  function somaSprite(cell, project, base, axisTip, elongation, color, highlight, image) {
    const shape = new Path2D();
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    const radius = cell.radius * base.size;
    if (cell.surface?.indices.length) {
      const { positions, indices } = cell.surface;
      const vertices = [];
      for (let i = 0; i < positions.length; i += 3) {
        const p = project({
          x: cell.soma.x + positions[i],
          y: cell.soma.y + positions[i + 1],
          z: cell.soma.z + positions[i + 2],
        });
        const x = p.x - base.x,
          y = p.y - base.y;
        vertices.push({ x, y });
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      for (let i = 0; i < indices.length; i += 3) {
        const a = vertices[indices[i]],
          b = vertices[indices[i + 1]],
          c = vertices[indices[i + 2]];
        const forward = (b.x - a.x) * (c.y - a.y) >= (b.y - a.y) * (c.x - a.x);
        const second = forward ? b : c,
          third = forward ? c : b;
        shape.moveTo(a.x, a.y);
        shape.lineTo(second.x, second.y);
        shape.lineTo(third.x, third.y);
        shape.closePath();
      }
    } else {
      const tip = project(axisTip),
        dx = tip.x - base.x,
        dy = tip.y - base.y;
      const stretch = 1 + (elongation - 1) * Math.min(1, Math.hypot(dx, dy) / radius);
      const major = radius * stretch;
      shape.ellipse(0, 0, major, radius / Math.sqrt(stretch), Math.atan2(dy, dx), 0, 2 * Math.PI);
      left = top = -major;
      right = bottom = major;
    }
    left -= 1;
    top -= 1;
    const width = right + 1 - left,
      height = bottom + 1 - top;
    const density = Math.min(3, 96 / Math.max(width, height));
    image.width = Math.max(1, Math.ceil(width * density));
    image.height = Math.max(1, Math.ceil(height * density));
    const pen = image.getContext("2d");
    const sx = image.width / width,
      sy = image.height / height;
    pen.setTransform(sx, 0, 0, sy, -left * sx, -top * sy);
    const fill = pen.createRadialGradient(
      -radius * 0.2,
      -radius * 0.25,
      0,
      0,
      0,
      Math.max(radius, width / 2, height / 2),
    );
    fill.addColorStop(0.26, highlight);
    fill.addColorStop(1, color);
    pen.fillStyle = fill;
    pen.fill(shape);
    return { image, left, top, width, height, size: base.size };
  }

  // activation
  var clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  function sq(a, b) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
  }
  function makeArbor(cell) {
    const points = [],
      index = /* @__PURE__ */ new Map(),
      edges = [],
      incident = [];
    const segments = [];
    const key = (p) => p.x + "," + p.y + "," + p.z;
    function node(p) {
      const k = key(p),
        idx = index.get(k);
      if (idx !== void 0) return idx;
      const n = points.length;
      points.push(p);
      incident.push([]);
      index.set(k, n);
      return n;
    }
    const somaIndex = node(cell.soma);
    for (const br of cell.branches) {
      const ids = br.points.map(node),
        rr = endpointRadii(br),
        row = [];
      segments.push(row);
      for (let j = 1; j < ids.length; j++) {
        const a = ids[j - 1],
          b = ids[j];
        if (a === b) {
          row.push(-1);
          continue;
        }
        const speed = (br.axon ? 1.65 : 0.96) * clamp(Math.sqrt((rr[j - 1] + rr[j]) / 0.6), 0.65, 1.45);
        const id = edges.length;
        edges.push({ a, b, length: Math.sqrt(sq(points[a], points[b])) / speed });
        incident[a].push(id);
        incident[b].push(id);
        row.push(id);
      }
    }
    // Only hand off to vertices connected to this soma. Sample the same 48
    // candidate contacts as the original field; a touched fragment may use its own.
    const connected = [somaIndex];
    const seen = new Uint8Array(points.length);
    seen[somaIndex] = 1;
    for (let i = 0; i < connected.length; i++) {
      const node = connected[i];
      for (const id of incident[node]) {
        const edge = edges[id];
        const next = edge.a === node ? edge.b : edge.a;
        if (!seen[next]) { seen[next] = 1; connected.push(next); }
      }
    }
    const stride = Math.max(1, Math.ceil(connected.length / 48));
    const contacts = connected.filter((_, i) => i % stride === 0);
    return { cell, points, edges, incident, somaIndex, segments, contacts };
  }
  function toHsl(rgb) {
    const [r, g, b] = rgb.map(channel => channel / 255);
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), range = hi - lo;
    const l = (hi + lo) / 2;
    if (!range) return { h: 0, s: 0, l };
    const sector = hi === r ? (g - b) / range : hi === g ? 2 + (b - r) / range : 4 + (r - g) / range;
    return { h: (sector * 60 + 360) % 360, s: range / (1 - Math.abs(2 * l - 1)), l };
  }
  function transferColor(a, b, t) {
    const hue = a.h + (((b.h - a.h + 540) % 360) - 180) * t;
    return `hsl(${hue},${(a.s + (b.s - a.s) * t) * 100}%,${(a.l + (b.l - a.l) * t) * 100}%)`;
  }
  const cableScreen = [0, 0, 0, 1];
  function addBands(ctx, front, tail, head, project) {
    const { bands, longest } = front.pattern,
      points = front.arbor.points;
    let lo = 0,
      hi = bands.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (bands[mid].start < tail - longest) lo = mid + 1;
      else hi = mid;
    }
    let n = 0;
    ctx.beginPath();
    for (let j = lo; j < bands.length; j++) {
      const b = bands[j];
      if (b.start >= head) break;
      if (b.end <= tail) continue;
      const rate = (b.to - b.from) / (b.end - b.start),
        f = b.from + (Math.max(tail, b.start) - b.start) * rate,
        t = b.from + (Math.min(head, b.end) - b.start) * rate;
      const a = points[b.a],
        z = points[b.b],
        dx = z.x - a.x,
        dy = z.y - a.y,
        dz = z.z - a.z;
      const p = project(a.x + dx * f, a.y + dy * f, a.z + dz * f, cableScreen);
      ctx.moveTo(p[0], p[1]);
      const q = project(a.x + dx * t, a.y + dy * t, a.z + dz * t, cableScreen);
      ctx.lineTo(q[0], q[1]);
      n++;
    }
    return n;
  }
  const somaGlowDuration = 1.8;
  const burstFade = 0.45;
  const burstDuration = 2.34 / pulseTravelRate + burstFade;

  function nearestVertex(arbor, point, candidates, distance, bestSquared = Infinity) {
    let best = -1;
    function consider(i) {
      if (distance && !Number.isFinite(distance[i])) return;
      const d = sq(arbor.points[i], point);
      if (d < bestSquared) {
        best = i;
        bestSquared = d;
      }
    }
    if (candidates) {
      for (const i of candidates) consider(i);
    } else {
      for (let i = 0; i < arbor.points.length; i++) consider(i);
    }
    return best;
  }

  // A tap opens a local neighborhood in physical space. The explicit Pulse
  // control in the inspector follows the measured directed graph for two hops.
  function planRelays(cells, out, source, directTap, solo) {
    const root = { index: source, parent: null, radius: 0 };
    const nodes = [root];
    if (solo) return nodes;
    const distance = i => sq(cells[i].soma, cells[source].soma);
    const order = (a, b) => distance(a) - distance(b);
    if (!directTap) {
      const seen = new Set([source]);
      root.depth = 0;
      for (const node of nodes) {
        if (node.depth >= 2) continue;
        for (const index of [...out[node.index]].sort(order)) {
          if (seen.has(index)) continue;
          seen.add(index);
          nodes.push({ index, parent: node, depth: node.depth + 1 });
        }
      }
      return nodes;
    }
    const ordered = cells.map((_, i) => i).filter(i => i !== source).sort(order);
    for (const index of ordered) {
      let parent = root;
      if (nodes.length > 3) {
        let nearest = Infinity;
        for (const candidate of nodes) {
          const d = sq(cells[index].soma, cells[candidate.index].soma);
          if (d < nearest) { nearest = d; parent = candidate; }
        }
      }
      nodes.push({ index, parent, radius: Math.sqrt(distance(index)) });
    }
    return nodes;
  }

  function tapLimit(nodes, charge) {
    const local = Math.min(4, nodes.length);
    const drive = clamp((charge - 1) / 3.6, 0, 1);
    if (!drive) return local;
    const near = nodes[local - 1].radius;
    const radius = near + (nodes[nodes.length - 1].radius - near) * drive ** 1.45;
    let limit = local;
    while (limit < nodes.length && nodes[limit].radius <= radius + 1e-6) limit++;
    return limit;
  }

  function createActivation(cells, pairs, records, canvas, project, view, status) {
    const ctx = canvas.getContext("2d"),
      out = cells.map(() => []),
      sites = /* @__PURE__ */ new Map(),
      topology = /* @__PURE__ */ new Map(),
      fromSoma = /* @__PURE__ */ new Map();
    for (const [a, b] of pairs) out[a].push(b);
    for (const [a, b, x, y, z] of records) {
      const key = a + "/" + b;
      if (!sites.has(key)) sites.set(key, []);
      sites.get(key).push({ pre: a, post: b, x, y, z });
    }
    const masks = new Map(), darkColors = new Map(), lightColors = new Map();
    const fronts = new Set(), somaHits = new Map();
    const relayCapacity = navigator.maxTouchPoints > 0 ? 10 : 14;
    let spread = null, lastInput = null;
    let frame = 0,
      timer = 0,
      lastPaint = 0,
      lastTap = -Infinity,
      charge = 0,
      expiry = 0,
      still = false;
    function arbor(i) {
      let a = topology.get(i);
      if (!a) {
        a = makeArbor(cells[i]);
        topology.set(i, a);
      }
      return a;
    }
    function pattern(i, input) {
      const a = arbor(i);
      if (input && !("node" in input && input.node === a.somaIndex)) {
        if ("edge" in input && lastInput?.index === i && lastInput.edge === input.edge &&
            lastInput.fraction === input.fraction) return lastInput.pattern;
        const p = traceArbor(a, input);
        if ("edge" in input) lastInput = { index: i, ...input, pattern: p };
        return p;
      }
      let p = fromSoma.get(i);
      if (!p) {
        p = traceArbor(a, { node: a.somaIndex });
        fromSoma.set(i, p);
      }
      return p;
    }
    function clear() {
      // The backing store is rounded to integer pixels at fractional DPR.
      ctx.save();
      ctx.resetTransform();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    function stop() {
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(timer);
      frame = timer = 0;
      fronts.clear();
      somaHits.clear();
      spread = null;
      clear();
      status("");
    }
    function colors(i, light) {
      const cache = light ? lightColors : darkColors;
      let ink = cache.get(i);
      if (!ink) {
        const material = cellMaterial(cells[i]);
        const pigment = light ? material.lightPigment : material.pigment;
        const gain = light ? 1 : 255 / Math.max(1, ...pigment);
        const lift = light ? 0.08 : 0.15, somaLift = light ? 0.53 : 0.62;
        const highlight = pigment.map(c => Math.round(c * gain * (1 - lift) + 255 * lift));
        const core = highlight.map(c => Math.round(c + (255 - c) * somaLift));
        ink = {
          base: `rgb(${pigment.map(Math.round)})`, wave: `rgb(${highlight})`, soma: `rgb(${core})`,
          hue: toHsl(highlight), halo: halo(pigment),
        };
        cache.set(i, ink);
      }
      return ink;
    }
    function relayContact(parent, index, directTap) {
      const from = parent.arbor, to = arbor(index);
      const distance = parent.pattern.distance;
      let exit = -1, entry = -1, earliest = Infinity;
      for (const p of sites.get(parent.index + "/" + index) || []) {
        const a = nearestVertex(from, p, null, distance, 13 ** 2);
        const b = nearestVertex(to, p, null, null, 13 ** 2);
        if (a >= 0 && b >= 0 && distance[a] < earliest) {
          exit = a; entry = b; earliest = distance[a];
        }
      }
      if (exit < 0 && !directTap) {
        // The connection is known, but its site is unavailable in this export.
        const gap = Math.sqrt(sq(from.cell.soma, to.cell.soma));
        return { entry: to.somaIndex, ready: parent.born + 0.27 + Math.min(0.33, gap / 560) };
      }
      if (exit < 0) {
        const target = between(from.cell.soma, to.cell.soma, 0.52);
        exit = nearestVertex(from, target, from.contacts, distance);
        if (exit < 0) exit = nearestVertex(from, target, null, distance);
        const towards = between(from.points[exit], to.cell.soma, 0.42);
        entry = nearestVertex(to, towards, to.contacts);
      }
      const start = from.points[exit], end = to.points[entry];
      return { entry, ready: parent.born + distance[exit] / parent.speed, start, end };
    }
    function halo(pigment) {
      const image = document.createElement("canvas");
      image.width = image.height = 64;
      const pen = image.getContext("2d");
      const gradient = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
      const rgb = pigment.map(Math.round).join(",");
      for (const t of [0, 0.12, 0.25, 0.4, 0.56, 0.72, 0.86, 1]) {
        const q = t * 3.6;
        const opacity = t === 1 ? 0 : (0.26 * Math.exp(-0.5 * q * q) + 0.05 * Math.exp(-0.16 * q * q)) / 0.31;
        gradient.addColorStop(t, `rgba(${rgb},${opacity})`);
      }
      pen.fillStyle = gradient;
      pen.fillRect(0, 0, 64, 64);
      return image;
    }
    function stamp(index, strength, mask, v) {
      const cell = cells[index], base = project(cell.soma.x, cell.soma.y, cell.soma.z);
      if (base[0] < -70 || base[0] > v.w + 70 || base[1] < -70 || base[1] > v.h + 70) return;
      const size = base[3] * v.scale, ink = colors(index, v.light);
      let slot = masks.get(index);
      // Reuse the measured silhouette during the tiny camera steps of idle drift.
      if (!slot || slot.ink !== ink || slot.roll !== v.roll ||
          Math.abs(v.yaw - slot.yaw) > 0.018 || Math.abs(v.pitch - slot.pitch) > 0.018 ||
          Math.abs(size / slot.body.size - 1) > 0.25) {
        const proj = (q) => {
          const a = project(q.x, q.y, q.z, cableScreen);
          return { x: a[0], y: a[1], size: a[3] * v.scale };
        };
        let tip, elongation;
        if (!cell.surface?.indices.length) {
          const shape = somaAxes(cell);
          tip = {
            x: cell.soma.x + cell.radius * shape.axis.x,
            y: cell.soma.y + cell.radius * shape.axis.y,
            z: cell.soma.z + cell.radius * shape.axis.z,
          };
          elongation = shape.elongation;
        }
        const image = slot?.body.image ?? document.createElement("canvas");
        const body = somaSprite(cell, proj, { x: base[0], y: base[1], size }, tip, elongation, ink.wave, ink.soma, image);
        slot = { yaw: v.yaw, pitch: v.pitch, roll: v.roll, ink, body };
        masks.set(index, slot);
      }
      const b = slot.body, zoom = size / b.size;
      if (!mask) {
        const r = Math.max(cell.radius * size * 2.7, 0.85 * zoom * Math.max(b.width, b.height));
        ctx.globalAlpha = strength * 0.93;
        ctx.drawImage(ink.halo, base[0] - r, base[1] - r, 2 * r, 2 * r);
      }
      ctx.globalAlpha = strength;
      ctx.drawImage(b.image, base[0] + b.left * zoom, base[1] + b.top * zoom, b.width * zoom, b.height * zoom);
    }
    const cableMasks = new Set();
    function drawBridge(f, now, fade, v) {
      const bridge = f.bridge, head = clamp((now - bridge.born) / bridge.duration, 0, 1);
      if (!head) return;
      const tail = Math.max(0, head - 0.46);
      const a = between(bridge.start, bridge.end, tail), b = between(bridge.start, bridge.end, head);
      const left = project(a.x, a.y, a.z), right = project(b.x, b.y, b.z);
      const from = colors(bridge.from, v.light).hue, to = colors(f.index, v.light).hue;
      const gradient = ctx.createLinearGradient(left[0], left[1], right[0], right[1]);
      gradient.addColorStop(0, transferColor(from, to, tail));
      gradient.addColorStop(0.5, transferColor(from, to, (tail + head) / 2));
      gradient.addColorStop(1, transferColor(from, to, head));
      ctx.beginPath();
      ctx.moveTo(left[0], left[1]);
      ctx.lineTo(right[0], right[1]);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 3.15 * v.scale;
      ctx.globalAlpha = 0.21 * fade;
      ctx.stroke();
      ctx.lineWidth = 1.08 * v.scale;
      ctx.globalAlpha = 0.97 * fade;
      ctx.stroke();
      cableMasks.add(bridge.from);
      cableMasks.add(f.index);
    }
    const somaCutoff = Math.exp(-somaGlowDuration / 0.65);
    function draw(now) {
      const v = view();
      clear();
      ctx.lineJoin = ctx.lineCap = "round";
      const fade = still ? 1 : clamp((expiry - now) / burstFade, 0, 1);
      cableMasks.clear();
      for (const f of fronts.values()) {
        const age = now - f.born;
        if (!still && age < 0) {
          if (f.bridge && fade > 0) drawBridge(f, now, fade, v);
          continue;
        }
        const tail = still ? 0 : (age - 0.22 * f.decay) * f.speed;
        if (fade > 0 && f.pattern && tail <= f.pattern.extent) {
          const head = still ? f.pattern.extent + 1 : age * f.speed;
          const ink = colors(f.index, v.light);
          if (addBands(ctx, f, tail, head, project)) {
            ctx.strokeStyle = ink.base;
            ctx.globalAlpha = still ? 0.14 : 0.22 * fade;
            ctx.lineWidth = v.scale * (still ? 2.43 : 3.15);
            ctx.stroke();
            ctx.strokeStyle = ink.wave;
            ctx.globalAlpha = still ? 0.67 : 0.96 * fade;
            ctx.lineWidth = v.scale * (still ? 0.77 : 1.08);
            ctx.stroke();
            cableMasks.add(f.index);
          }
          if (!still && age < 0.2) {
            const q = f.pattern.origin, p = project(q.x, q.y, q.z);
            const r = 6 * p[3] * v.scale;
            ctx.globalAlpha = fade * 0.9 * (1 - age / 0.2);
            ctx.drawImage(ink.halo, p[0] - r, p[1] - r, 2 * r, 2 * r);
          }
        }
        if (still) somaHits.set(f.index, f.somaArrival);
      }
      if (cableMasks.size) {
        ctx.globalCompositeOperation = "destination-out";
        for (const index of cableMasks) stamp(index, 1, true, v);
        ctx.globalCompositeOperation = "source-over";
      }
      for (const [index, arrival] of somaHits) {
        const age = now - arrival;
        if (!still && age >= somaGlowDuration) somaHits.delete(index);
        else stamp(index, still ? 0.8 : (Math.exp(-age / 0.65) - somaCutoff) / (1 - somaCutoff), false, v);
      }
      ctx.globalAlpha = 1;
    }
    function front(index, input, born, rate, direct) {
      const a = arbor(index), p = pattern(index, input);
      const speed = p.speed * rate;
      return {
        index, arbor: a, pattern: p, speed, born, direct,
        decay: 1 / Math.sqrt(rate),
        cableEnd: born + p.extent / speed + 0.34 / Math.sqrt(rate),
        somaArrival: born + p.distance[a.somaIndex] / speed,
      };
    }

    function advance(now) {
      let relays = 0;
      for (const f of fronts) {
        // A soma keeps its own fade after its cable is gone or a later tap replaces it.
        if (f.somaArrival <= Math.min(now, expiry) && now - f.somaArrival < somaGlowDuration &&
            f.somaArrival > (somaHits.get(f.index) ?? -Infinity)) somaHits.set(f.index, f.somaArrival);
        if (now < Math.min(expiry, f.cableEnd)) {
          if (!f.direct) relays++;
        } else fronts.delete(f);
      }
      if (!spread || !spread.pending || now >= expiry - burstFade) return;
      const { nodes, limit, directTap } = spread;
      const drive = directTap ? Math.max(0, limit - 4) / Math.max(1, cells.length - 4) : 0;
      const rate = 1 + 9 * drive;
      let slots = directTap
        ? Math.min(1 + Math.round(3 * drive), relayCapacity + Math.round(8 * drive) - relays)
        : 4;
      let newContacts = 4;
      // Defer arbor tracing until the parent reaches this contact. A burst
      // gets a bounded slice per paint, even when taps recruit the whole field.
      const deadline = performance.now() + 3;
      for (let n = 1; n < limit && slots > 0; n++) {
        const node = nodes[spread.cursor];
        spread.cursor = spread.cursor % (limit - 1) + 1;
        const parent = node.parent.front;
        if (node.front || !parent || parent.born > now) continue;
        if (!node.contact) {
          if (!newContacts) continue;
          node.contact = relayContact(parent, node.index, directTap);
          newContacts--;
        }
        const contact = node.contact;
        if (now >= contact.ready) {
          const gap = contact.start ? Math.sqrt(sq(contact.start, contact.end)) : 0;
          const duration = gap ? Math.max(0.065, Math.min(0.55, 0.12 + gap / 235) / rate) / pulseTravelRate : 0;
          const f = front(node.index, { node: contact.entry }, now + duration, rate, false);
          if (duration) f.bridge = { from: parent.index, start: contact.start, end: contact.end, born: now, duration };
          node.front = f;
          fronts.add(f);
          spread.pending--;
          slots--;
        }
        if (performance.now() >= deadline) break;
      }
    }

    function tick(t) {
      frame = 0;
      const now = t / 1e3;
      if (!view().visible) { stop(); return; }
      if (now - lastPaint >= 1 / 30 - 0.0005) {
        advance(now);
        if (!fronts.size && !somaHits.size && (!spread?.pending || now >= expiry - burstFade)) {
          stop();
          return;
        }
        lastPaint = now;
        draw(now);
      }
      frame = requestAnimationFrame(tick);
    }
    function start(i, hit, mode) {
      const v = view();
      if (!v.visible) return;
      const now = performance.now() / 1e3;
      const directTap = mode === "tap", interval = now - lastTap;
      const continuing = directTap && interval < 1.5;
      charge = directTap ? nextCharge(continuing ? charge : 0, interval) : 1;
      lastTap = directTap ? now : -Infinity;

      if (frame) cancelAnimationFrame(frame);
      clearTimeout(timer);
      frame = timer = 0;
      if (!directTap || still || v.still) somaHits.clear();
      if (!directTap || still || v.still || now >= expiry) {
        fronts.clear();
        spread = null;
      }
      still = v.still;
      let input;
      if (hit && !hit.onSoma && hit.branch >= 0) {
        const edge = arbor(i).segments[hit.branch]?.[hit.segment];
        if (edge >= 0) input = { edge, fraction: clamp(hit.fraction, 0, 1) };
      }
      const source = front(i, input, now, 1, true);
      const inputs = Array.from(fronts).filter(f => f.direct);
      if (inputs.length >= 4) fronts.delete(inputs[1]);
      fronts.add(source);

      if (!continuing || spread?.nodes[0].index !== i || spread.solo !== v.solo ||
          (!spread.pending && tapLimit(spread.nodes, charge) <= spread.limit)) {
        const nodes = planRelays(cells, out, i, directTap, v.solo);
        nodes[0].front = source;
        spread = { nodes, limit: 1, pending: 0, cursor: 1, directTap, solo: v.solo };
      }
      const limit = directTap ? Math.max(spread.limit, tapLimit(spread.nodes, charge)) : spread.nodes.length;
      spread.pending += limit - spread.limit;
      spread.limit = limit;
      expiry = now + (directTap ? burstDuration : 7.6);
      status(" · Simulated pulse · " + limit + " cell" + (limit === 1 ? "" : "s"));
      if (still) {
        for (const node of spread.nodes.slice(1, limit)) {
          somaHits.set(node.index, now);
        }
        draw(now);
        timer = window.setTimeout(stop, 900);
      } else {
        lastPaint = -Infinity;
        frame = requestAnimationFrame(tick);
      }
    }
    return {
      start,
      stop,
      repaint: () => {
        // A travelling wave already has a scheduled frame at the current camera pose.
        if (still && fronts.size) draw(performance.now() / 1e3);
      },
      resetCharge: () => {
        lastTap = -Infinity;
        charge = 0;
      },
    };
  }

  // Initialization
  Object.assign(window, {
    fieldTissue: { prepareNeuronGL, initNeuronGL, cellMaterial, createActivation, mapCells, setFocalArbor: () => {} },
  });
})();
