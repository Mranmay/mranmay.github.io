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
  function appendSurface(cell, surface, pigment, packed, triangles, cellIndex) {
    const { positions, indices } = surface;
    const normals = new Float32Array(positions.length);
    const base = packed.length / 9;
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
      triangles.push(base + indices[i], base + indices[i + 1], base + indices[i + 2]);
    }
    for (let i = 0; i < positions.length; i += 3) {
      const magnitude = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
      packed.push(
        cell.soma.x + positions[i],
        cell.soma.y + positions[i + 1],
        cell.soma.z + positions[i + 2],
        normals[i] / magnitude,
        normals[i + 1] / magnitude,
        normals[i + 2] / magnitude,
        ...pigment,
        cellIndex,
      );
    }
  }
  async function initNeuronGL(canvas, cells) {
    let candidate;
    try {
      candidate = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: true,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      });
    } catch {
      return null;
    }
    if (!candidate) return null;
    const gl = candidate;
    function compile(type, source) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    }
    const parallelCompile = gl.getExtension("KHR_parallel_shader_compile");
    async function link(vertex, fragment) {
      const vert = compile(gl.VERTEX_SHADER, vertex),
        frag = compile(gl.FRAGMENT_SHADER, fragment);
      const program2 = gl.createProgram();
      if (vert && frag && program2) {
        gl.attachShader(program2, vert);
        gl.attachShader(program2, frag);
        gl.linkProgram(program2);
      }
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      if (program2 && parallelCompile) {
        while (
          !gl.isContextLost() &&
          !gl.getProgramParameter(program2, parallelCompile.COMPLETION_STATUS_KHR)
        ) {
          await new Promise((resolve) => setTimeout(resolve, 16));
        }
      }
      if (!program2 || !gl.getProgramParameter(program2, gl.LINK_STATUS)) {
        if (program2) gl.deleteProgram(program2);
        return null;
      }
      return program2;
    }
    // The GPU can compile both programs while the CPU prepares the neuron geometry.
    const programs = Promise.all([link(vertexSource, fragmentSource), link(opticalVertex, opticalFragment)]);
    const sorted = cells.slice().sort((a, b) => a.soma.z - b.soma.z);
    const cellIndices = new Map(cells.map((c, i) => [c.id, i]));
    let currentCell = 0;
    const fibers = [];
    const somas = [];
    const luminousFibers = [];
    const glowSites = [];
    const meshVertices = [],
      triangles = [];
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
        appendSurface(cell, surface, pigment, meshVertices, triangles, currentCell);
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
    const [program, opticalProgram] = await programs;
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
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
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
    const mesh = triangles.length ? upload(meshVertices, false) : null;
    const elementBuffer = mesh ? gl.createBuffer() : null;
    if (mesh && elementBuffer) {
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(triangles), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    const indexCount = triangles.length;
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
        gl.deleteSync(lastFrame);
        lastFrame = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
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
    return { cell, points, edges, incident, somaIndex, segments, contacts: [] };
  }
  function css(rgb, bright, light) {
    const vals = rgb.map((v) => Math.round(light ? v * (1 - bright * 0.48) : v + (255 - v) * bright));
    return "rgb(" + vals.join(",") + ")";
  }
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
      const p = project(a.x + dx * f, a.y + dy * f, a.z + dz * f),
        q = project(a.x + dx * t, a.y + dy * t, a.z + dz * t);
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      n++;
    }
    return n;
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
    const masks = /* @__PURE__ */ new Map(),
      haloCache = /* @__PURE__ */ new Map();
    const fronts = /* @__PURE__ */ new Map();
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
      if (input) return traceArbor(a, input);
      let p = fromSoma.get(i);
      if (!p) {
        p = traceArbor(a, { node: a.somaIndex });
        fromSoma.set(i, p);
      }
      return p;
    }
    function clear() {
      const v = view();
      ctx.clearRect(0, 0, v.w, v.h);
    }
    function stop() {
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(timer);
      frame = timer = 0;
      fronts.clear();
      clear();
      status("");
    }
    function colors(i) {
      const v = view(),
        m = cellMaterial(cells[i]);
      return v.light ? m.lightPigment : m.pigment;
    }
    function near(a, p, distance) {
      let closest = -1,
        best = 13 ** 2;
      for (let j = 0; j < a.points.length; j++) {
        if (distance && !Number.isFinite(distance[j])) continue;
        const d = sq(a.points[j], p);
        if (d < best) {
          best = d;
          closest = j;
        }
      }
      return closest;
    }
    function transfer(parent, dst, tempo) {
      const found = sites.get(parent.index + "/" + dst) || [],
        to = arbor(dst);
      let best = Infinity,
        entry = -1;
      for (const p of found) {
        const a = near(parent.arbor, p, parent.pattern.distance),
          b = near(to, p);
        if (a < 0 || b < 0) continue;
        const lag = parent.pattern.distance[a] / parent.speed + 0.085 / tempo;
        if (lag < best) {
          best = lag;
          entry = b;
        }
      }
      if (entry >= 0) return { lag: best, stim: { node: entry } };
      return {
        lag: (0.27 + Math.min(0.33, Math.sqrt(sq(parent.arbor.cell.soma, to.cell.soma)) / 560)) / tempo,
        stim: void 0,
      };
    }
    function halo(color, isLight) {
      const k = color.join(",") + isLight;
      let s = haloCache.get(k);
      if (s) return s;
      s = document.createElement("canvas");
      s.width = s.height = 64;
      const p = s.getContext("2d"),
        g = p.createRadialGradient(32, 32, 0, 32, 32, 32);
      const col = color.map(Math.round);
      for (const [radius, opacity] of [
        [0, 0.82],
        [0.28, 0.65],
        [0.55, 0.18],
        [0.78, 0.06],
        [1, 0],
      ])
        g.addColorStop(radius, "rgba(" + col.join(",") + "," + opacity + ")");
      p.fillStyle = g;
      p.fillRect(0, 0, 64, 64);
      haloCache.set(k, s);
      return s;
    }
    function stamp(front, strength, mask) {
      const cell = front.arbor.cell,
        v = view(),
        base = project(cell.soma.x, cell.soma.y, cell.soma.z),
        color = colors(front.index);
      if (!base || base[0] < -70 || base[0] > v.w + 70 || base[1] < -70 || base[1] > v.h + 70) return;
      const key = [
        Math.round(v.yaw * 120),
        Math.round(v.pitch * 120),
        Math.round(base[3] * v.scale * 100),
        v.light,
      ].join("/");
      let slot = masks.get(front.index);
      if (!slot || slot.v !== key) {
        const proj = (q) => {
          const a = project(q.x, q.y, q.z);
          return { x: a[0], y: a[1], size: a[3] * v.scale };
        };
        const shape = somaAxes(cell),
          tip = {
            x: cell.soma.x + cell.radius * shape.axis.x,
            y: cell.soma.y + cell.radius * shape.axis.y,
            z: cell.soma.z + cell.radius * shape.axis.z,
          };
        const img = slot?.body.image ?? document.createElement("canvas");
        const body = somaSprite(
          cell,
          proj,
          { x: base[0], y: base[1], size: base[3] * v.scale },
          tip,
          shape.elongation,
          css(color, 0.04, v.light),
          css(color, v.light ? 0.16 : 0.52, v.light),
          img,
        );
        slot = { v: key, body };
        masks.set(front.index, slot);
      }
      const b = slot.body;
      ctx.globalAlpha = strength;
      if (!mask) {
        const r = Math.max(cell.radius * base[3] * v.scale * 2.7, 0.85 * Math.max(b.width, b.height));
        ctx.drawImage(halo(color, v.light), base[0] - r, base[1] - r, 2 * r, 2 * r);
      }
      ctx.drawImage(b.image, base[0] + b.left, base[1] + b.top, b.width, b.height);
    }
    function draw(now) {
      clear();
      const v = view();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const bodyHits = [];
      const tints = /* @__PURE__ */ new Set();
      const fade = still ? 1 : clamp((expiry - now) / 0.52, 0, 1);
      const total = fronts.size;
      for (const f of fronts.values()) {
        const age = now - f.born;
        if (!still && age < 0) continue;
        const tail = still ? 0 : (age - 0.285) * f.speed,
          head = still ? f.pattern.extent + 1 : Math.max(0.5, age * f.speed);
        const color = colors(f.index);
        if (addBands(ctx, f, tail, head, project)) {
          const width = clamp(v.scale * 0.62, 1.15, 3.8) * (f.direct ? 1 : 0.86);
          ctx.strokeStyle = css(color, 0, v.light);
          ctx.globalAlpha = fade * (still ? 0.24 : 0.42);
          ctx.lineWidth = width * (total > 30 ? 2.45 : 3.3);
          ctx.stroke();
          ctx.strokeStyle = css(color, v.light ? 0.22 : 0.42, v.light);
          ctx.globalAlpha = fade * (still ? 0.7 : 0.97);
          ctx.lineWidth = width;
          ctx.stroke();
          tints.add(f);
        }
        if (!still && age < 0.24) {
          const q = f.pattern.origin,
            p = project(q.x, q.y, q.z),
            r = clamp(7 * v.scale * p[3], 12, 57);
          ctx.globalAlpha = 0.88 * (1 - age / 0.24);
          ctx.drawImage(halo(color, v.light), p[0] - r, p[1] - r, 2 * r, 2 * r);
        }
        const at = f.pattern.distance[f.arbor.somaIndex] / f.speed,
          bodyAge = age - at;
        if (still || (bodyAge >= 0 && bodyAge < 2.25)) {
          const part = still
            ? 0.86
            : clamp(
                (Math.exp(-bodyAge / 0.77) - Math.exp(-2.25 / 0.77)) / (1 - Math.exp(-2.25 / 0.77)),
                0,
                1,
              );
          bodyHits.push({ f, strength: part * fade });
        }
      }
      ctx.globalCompositeOperation = "destination-out";
      for (const f of tints) stamp(f, 1, true);
      ctx.globalCompositeOperation = "source-over";
      for (const r of bodyHits) stamp(r.f, r.strength, false);
      ctx.globalAlpha = 1;
    }
    function tick(t) {
      frame = 0;
      const now = t / 1e3;
      const v = view();
      if (!v.visible || now >= expiry) {
        stop();
        return;
      }
      if (now - lastPaint >= 0.029) {
        lastPaint = now;
        draw(now);
      }
      frame = requestAnimationFrame(tick);
    }
    function start(i, hit, mode) {
      const v = view();
      if (!v.visible) return;
      const now = performance.now() / 1e3;
      const directTap = mode === "tap";
      charge = directTap ? nextCharge(now - lastTap > 2.8 ? 0 : charge, now - lastTap) : 1;
      lastTap = directTap ? now : -Infinity;
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(timer);
      frame = timer = 0;
      const wasStill = still;
      still = v.still;
      if (!directTap || wasStill || still) fronts.clear();
      else for (const [idx, f] of fronts) if (f.last <= now) fronts.delete(idx);
      const drive = directTap ? clamp((charge - 1) / 3.45, 0, 1) : 0,
        tempo = 1 + drive * 3.1;
      const limit = v.solo
        ? 1
        : directTap
          ? Math.min(cells.length, 3 + Math.round((cells.length - 3) * drive ** 1.65))
          : cells.length;
      const seen = /* @__PURE__ */ new Set(),
        ordered = [];
      const order = (x, y) => sq(cells[x].soma, cells[i].soma) - sq(cells[y].soma, cells[i].soma);
      function add(index, parent, depth) {
        if (!seen.has(index) && ordered.length < limit) {
          seen.add(index);
          ordered.push({ index, parent, depth });
        }
      }
      add(i, -1, 0);
      for (let n = 0; n < ordered.length && ordered.length < limit; n++) {
        const node = ordered[n];
        if (!directTap && node.depth >= 2) continue;
        for (const child of [...out[node.index]].sort(order)) add(child, node.index, node.depth + 1);
        if (directTap && n === 0 && ordered.length < Math.min(limit, 3)) {
          const nearest = cells.map((_, j) => j).sort(order);
          for (const idx of nearest) {
            if (ordered.length >= Math.min(limit, 3)) break;
            add(idx, -1, 0);
          }
        }
      }
      let stim;
      if (hit && !hit.onSoma && hit.branch >= 0) {
        const id = arbor(i).segments[hit.branch]?.[hit.segment];
        if (id !== void 0 && id >= 0) stim = { edge: id, fraction: clamp(hit.fraction, 0, 1) };
      }
      const batch = /* @__PURE__ */ new Map();
      let directCount = 0;
      for (const node of ordered) {
        let input = node.index === i ? stim : void 0,
          born = now;
        if (node.parent >= 0) {
          const source = batch.get(node.parent);
          const relay = transfer(source, node.index, tempo);
          input = relay.stim;
          born = source.born + relay.lag;
        } else {
          born += directCount++ * 0.075;
        }
        const existing = fronts.get(node.index);
        if (existing && node.index !== i && existing.last > now + 0.15 && existing.born <= born) {
          batch.set(node.index, existing);
          continue;
        }
        const p = pattern(node.index, input),
          speed = p.speed * tempo;
        const life = Math.max(
          p.extent / speed + 0.35,
          (Number.isFinite(p.distance[arbor(node.index).somaIndex])
            ? p.distance[arbor(node.index).somaIndex] / speed
            : 0) + 2.25,
        );
        const f = {
          index: node.index,
          arbor: arbor(node.index),
          pattern: p,
          speed,
          born,
          last: born + life,
          direct: node.parent < 0,
        };
        fronts.set(node.index, f);
        batch.set(node.index, f);
      }
      expiry = still
        ? now + 1.3
        : Math.min(now + 7.6, Math.max(...Array.from(fronts.values(), (f) => f.last)) + 0.06);
      status(" \xB7 Simulated pulse \xB7 " + ordered.length + " cell" + (ordered.length === 1 ? "" : "s"));
      lastPaint = now;
      draw(now);
      if (still) {
        timer = window.setTimeout(stop, 1300);
      } else frame = requestAnimationFrame(tick);
    }
    return {
      start,
      stop,
      repaint: () => {
        if (fronts.size) draw(performance.now() / 1e3);
      },
      resetCharge: () => {
        lastTap = -Infinity;
        charge = 0;
      },
    };
  }

  // Initialization
  Object.assign(window, {
    fieldTissue: { initNeuronGL, cellMaterial, createActivation, mapCells, setFocalArbor: () => {} },
  });
})();
