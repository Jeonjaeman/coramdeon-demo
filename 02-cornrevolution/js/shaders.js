/* Coramdeon 02: 셰이더 모음 (레퍼런스의 원리를 따라 새로 작성) */

/* 1. 컷(이미지 + 깊이맵) 평면
 *    깊이만큼 z 로 밀어내되, 기준 시점(카메라 정면)에서는 그림이 일그러지지 않도록 xy 를 되돌려 준다.
 *    그래서 시점이 움직일 때만 시차가 생긴다. */
export const SHOT_VS = /* glsl */`
uniform sampler2D uDepth;
uniform float uAmp, uFlip, uCam;
uniform vec2 uOff;
varying vec2 vUv;
varying float vD;
void main(){
  vUv = uv;
  vec2 duv = vec2(mix(uv.x, 1. - uv.x, uFlip), uv.y);
  float d = texture2D(uDepth, duv).r;
  vD = d;
  float dz = (d - .5) * uAmp;
  vec3 p = position;
  float k = 1. - dz / uCam;
  p.xy = (p.xy + uOff) * k - uOff;
  p.z += dz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;

export const SHOT_FS = /* glsl */`
precision highp float;
uniform sampler2D uMap;
uniform float uOpacity, uFlip, uFocus, uBlur, uBlurAll, uExpo, uSat;
uniform vec2 uPx;
uniform vec3 uTint;
varying vec2 vUv;
varying float vD;
void main(){
  vec2 uv = vec2(mix(vUv.x, 1. - vUv.x, uFlip), vUv.y);
  /* 가짜 심도: 초점 깊이에서 멀수록 번짐 반경이 커진다 */
  float r = smoothstep(.06, .55, abs(vD - uFocus)) * uBlur + uBlurAll;
  /* 분기 없이 항상 육각 7탭(분기 안에서 샘플하면 밉 선택이 깨져 경계에 점선이 생긴다) */
  float b = log2(1. + r) * .9;
  vec2 o = uPx * r;
  vec3 c = texture2D(uMap, uv, b * .5).rgb * 1.5;
  c += texture2D(uMap, uv + o * vec2( 1.0,  0.0), b).rgb;
  c += texture2D(uMap, uv + o * vec2(-1.0,  0.0), b).rgb;
  c += texture2D(uMap, uv + o * vec2( 0.5,  0.866), b).rgb;
  c += texture2D(uMap, uv + o * vec2(-0.5,  0.866), b).rgb;
  c += texture2D(uMap, uv + o * vec2( 0.5, -0.866), b).rgb;
  c += texture2D(uMap, uv + o * vec2(-0.5, -0.866), b).rgb;
  c /= 7.5;
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(l), c, uSat) * uTint * uExpo;
  gl_FragColor = vec4(c, uOpacity);
}`;

/* 2. 절차 파티클: 상자 안을 흐르며 되감기고, 초점 거리에서 멀수록 크고 흐린 다각형 보케가 된다 */
export const PT_VS = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uFocusZ, uDof, uScale, uWander;
uniform vec3 uBox, uCenter, uFlow;
uniform vec2 uSize;
varying float vBlur, vFade;
varying vec4 vSeed;
void main(){
  vSeed = aSeed;
  vec3 p = position + uFlow * uTime * (.55 + .9 * aSeed.x);
  p = mod(p + uBox * .5, uBox) - uBox * .5;
  vec3 e = smoothstep(vec3(.5), vec3(.38), abs(p / uBox));
  vFade = e.x * e.y * e.z;
  float t = uTime;
  p += uWander * vec3(
    sin(t * .31 * (.5 + aSeed.y) + aSeed.z * 6.283),
    cos(t * .27 * (.5 + aSeed.z) + aSeed.w * 6.283),
    sin(t * .23 * (.5 + aSeed.w) + aSeed.x * 6.283));
  vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.);
  float dist = -mv.z;
  vBlur = smoothstep(0., uDof, abs(dist - uFocusZ));
  vFade *= smoothstep(.6, 1.6, dist);
  gl_PointSize = mix(uSize.x, uSize.y, vBlur) * uScale * (.55 + .9 * aSeed.w);
  gl_Position = projectionMatrix * mv;
}`;

export const PT_FS = /* glsl */`
precision highp float;
uniform vec3 uColA, uColB;
uniform float uOpacity, uSides, uTwinkle, uSoft, uTime;
varying float vBlur, vFade;
varying vec4 vSeed;
float ngon(vec2 p, float n){
  float a = atan(p.x, p.y), seg = 6.2831853 / n;
  return cos(floor(.5 + a / seg) * seg - a) * length(p);
}
void main(){
  vec2 p = gl_PointCoord * 2. - 1.;
  float d = uSides < 2.5 ? length(p) : ngon(p, uSides) * 1.08;
  float edge = clamp(mix(.16, .62, vBlur) + uSoft, .02, 1.);
  float shape = smoothstep(1., 1. - edge, d);
  float rim = 1. + .25 * smoothstep(.5, .95, d) * (1. - uSoft) * vBlur;
  float tw = mix(1., .5 + .5 * sin(uTime * (.8 + 2.6 * vSeed.y) + vSeed.z * 40.), uTwinkle);
  tw *= tw;
  float a = shape * mix(1., .38, vBlur) * uOpacity * mix(1., tw, uTwinkle) * vFade;
  vec3 col = mix(uColA, uColB, step(.68, vSeed.x)) * rim;
  gl_FragColor = vec4(col, a);
}`;

/* 3. 합성: 두 챕터의 렌더 타깃을 사선 경계로 잇는다. 경계의 기울기는 스크롤 속도에 따라 변한다.
 *    그 위에 먹빛 가림(글 자리), 경계의 금빛 선, 비네트, 정적 그레인. */
export const COMP_VS = /* glsl */`
void main(){ gl_Position = vec4(position.xy, 0., 1.); }`;

export const COMP_FS = /* glsl */`
precision highp float;
uniform sampler2D tA, tB;
uniform vec2 uRes;
uniform float uEdge, uSlope, uHasB, uReveal, uDim, uScrimA, uScrimB, uCenterA, uCenterB, uMobile, uSeam;
float hash(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float x = uv.x * 2. - 1., y = 1. - uv.y;
  float e = uEdge - x * uSlope;
  float f = 1.25 / uRes.y;
  float m = uHasB * smoothstep(e - f, e + f, y);
  vec3 a = texture2D(tA, uv).rgb;
  vec3 b = texture2D(tB, uv).rgb;
  float below = y - e;
  b *= 1. - .5 * exp(-max(below, 0.) * 11.);          /* 위 챕터가 아래 챕터에 드리우는 그림자 */
  vec3 c = mix(a, b, m);
  float s = mix(uScrimA, uScrimB, m);
  float side = mix(smoothstep(.74, .04, uv.x) * .86, smoothstep(.64, .16, uv.y) * .93, uMobile);
  c *= 1. - s * side;
  float cen = mix(uCenterA, uCenterB, m);
  vec2 q = uv - vec2(.5, .47);
  c *= 1. - cen * .5 * exp(-dot(q * vec2(1., 2.4), q * vec2(1., 2.4)) * 7.);
  float seam = exp(-abs(below) * uRes.y / 1.4) + .22 * exp(-abs(below) * uRes.y / 18.);
  c += uHasB * uSeam * seam * vec3(.86, .70, .42);
  vec2 v = uv - .5;
  c *= 1. - dot(v, v) * .62;
  c *= uReveal * uDim;
  c += (hash(gl_FragCoord.xy) - .5) * .045;
  gl_FragColor = vec4(c, 1.);
}`;
