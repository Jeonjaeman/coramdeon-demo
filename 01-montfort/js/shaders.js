/* Coramdeon 시안 01 셰이더. 레퍼런스의 원리(연속 값 uChapter 하나로 등장·퇴장, 노이즈 경계 와이프, 핑퐁 잔상)만 따르고 코드는 새로 썼다.
 * 색은 전부 sRGB 값 그대로 다룬다(텍스처 colorSpace 미지정, 출력 변환 없음). */

const NOISE = /* glsl */`
uniform sampler2D tNoise;
float fbm(vec2 p){
  return texture2D(tNoise, p).r * .52 + texture2D(tNoise, p * 2.07 + vec2(.37, .11)).g * .31 + texture2D(tNoise, p * 4.3 + vec2(.71, .53)).b * .17;
}
float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
`;

/* 사진 평면: 기준 카메라(uRef)에서 본 시선 방향으로 깊이만큼 당겨 온다. 기준 위치에서는 원본 사진과 똑같이 보이고,
 * 카메라가 거기서 벗어난 만큼만 시차가 생긴다(가장자리 늘어짐을 이동량에 비례하게 묶어 둠). */
export const PLANE_VERT = /* glsl */`
uniform sampler2D tDepth;
uniform vec3 uRef;
uniform float uAmp, uHasDepth, uPseudo;
varying vec2 vUv;
varying float vDepth;
void main(){
  vUv = uv;
  float d = uHasDepth > .5 ? textureLod(tDepth, uv, 2.0).r : uPseudo * smoothstep(.6, 0., uv.y);
  vDepth = d;
  vec4 wp = modelMatrix * vec4(position, 1.);
  wp.xyz = uRef + (wp.xyz - uRef) * (1. - uAmp * d);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const PLANE_FRAG = /* glsl */`
uniform sampler2D tMap, tTrail;
uniform float uChapter, uTime, uRatio, uFade, uIn, uOut, uTrailOn, uFlipY, uNoiseAmp, uFog, uVig, uBand, uSoft, uCloudAmt;
uniform vec2 uRes, uMouseUv;
uniform vec4 uInAxis, uOutAxis, uWater;
uniform vec3 uCloud, uFogCol, uShadeCol;
uniform vec3 uShade;      // x: -1 왼쪽 / 1 오른쪽 / 0 전체, y: 세기, z: 아래쪽 추가 세기
varying vec2 vUv;
varying float vDepth;
${NOISE}
float delay(vec4 ax, vec2 s){ return ax.x * s.x + ax.y * s.y + ax.z * abs(s.x - .5) * 2. + ax.w; }
void main(){
  vec2 s = gl_FragCoord.xy / uRes;
  vec2 q = vec2(s.x * uRatio, s.y);
  float tr = uTrailOn > .5 ? texture2D(tTrail, s).r : 0.;
  vec2 uv = vUv + uMouseUv;
  if (uFlipY > .5) uv.y = 1. - uv.y;

  // 수면 일렁임: 마스크 안에서만 가로로 길게 늘인 노이즈 두 장으로 UV를 민다
  if (uWater.x > 0.) {
    float m = smoothstep(uWater.y, uWater.y - .08, vUv.y) * smoothstep(uWater.z, uWater.z + .16, vUv.x + (uWater.y - vUv.y) * uWater.w);
    vec2 rp = vec2(vUv.x * 2.2, vUv.y * 22.);
    float r1 = texture2D(tNoise, rp * .11 + vec2(uTime * .011, uTime * .026)).g - .5;
    float r2 = texture2D(tNoise, rp * .29 - vec2(uTime * .017, uTime * .041)).b - .5;
    uv += vec2(r1 * .012 + r2 * .006, r2 * .0035) * m * uWater.x * (1. + tr * 1.5);
  }
  // 손길이 지나간 자리는 살짝 굴절
  uv += tr * .012 * (vec2(texture2D(tNoise, q * .7 + uTime * .02).r, texture2D(tNoise, q * .7 - uTime * .02).g) - .5);

  vec3 col = texture2D(tMap, uv).rgb;

  // 거리 안개(먼 곳일수록, 노이즈로 흐르게)
  if (uFog > 0.) {
    float f = fbm(q * vec2(.55, 1.3) + vec2(uTime * .008, 0.));
    float band = smoothstep(.25, .75, f + (.5 - abs(vUv.y - .52) * 2.2) * .5);
    col = mix(col, uFogCol, uFog * band * (1. - vDepth) * (1. - tr * .8));
  }
  // 글자 자리 가림막
  float sh = uShade.x < -.5 ? smoothstep(.82, .05, s.x) : (uShade.x > .5 ? smoothstep(.18, .95, s.x) : 1.);
  col = mix(col, uShadeCol, clamp(uShade.y * sh + uShade.z * smoothstep(.5, 0., s.y), 0., 1.));
  // 비네트
  vec2 vg = (s - .5) * vec2(1.15, 1.);
  col *= 1. - uVig * dot(vg, vg) * 1.6;

  // 구름 와이프: uChapter가 문턱(uOut)을 넘으면 화면 위치에 따라 순서대로, 노이즈 경계로 뜯겨 나간다
  float nL = fbm(q * .42 + vec2(uTime * .006, -uTime * .004));
  float nS = texture2D(tNoise, q * 1.9 + nL * .25 + vec2(0., uTime * .01)).g;
  float nz = (nL - .5) * uNoiseAmp + (nS - .5) * uNoiseAmp * .14 + tr * .09;
  float cl = fbm(q * 1.25 + vec2(uTime * .012, -uTime * .007) + nL * .3);
  vec3 cloud = uCloud * mix(.83, 1.05, smoothstep(.25, .8, cl));

  float wo = uChapter - uOut - delay(uOutAxis, s) + nz;
  float fogOut = smoothstep(-uBand, .0, wo);
  float aOut = 1. - smoothstep(0., uSoft, wo);
  float wi = uChapter - uIn - delay(uInAxis, s) + nz;
  float aIn = smoothstep(0., .055, wi);
  float fogIn = 1. - smoothstep(.02, .06 + uBand, wi);
  float fg = max(fogOut * uCloudAmt, fogIn);
  col = mix(col, cloud, clamp(fg * fg * (.35 + 1.1 * cl) + pow(fg, 5.) * .6, 0., 1.));

  float a = aOut * aIn * uFade;
  if (a < .004) discard;
  gl_FragColor = vec4(col, a);
}`;

export const FS_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/* 배경: 장면 뒤에 늘 깔리는 한 장. uChapter 구간마다 하늘·구름·한지와 먹 능선으로 바뀐다 */
export const BG_FRAG = /* glsl */`
uniform float uChapter, uTime, uRatio, uDark, uRidgeOk, uHanjiOk, uTall;
uniform sampler2D tHanji, tRidge;
varying vec2 vUv;
${NOISE}
vec3 paper(vec2 s, vec2 q){
  vec3 hj = uHanjiOk > .5 ? texture2D(tHanji, q * vec2(.42, .75) + vec2(0., uChapter * .035)).rgb : vec3(.94, .9, .8);
  float g = lum(hj);
  vec3 light = vec3(.952, .93, .882) * (1. + (g - .88) * 1.1);
  vec3 dark = vec3(.068, .064, .056) * (1. + (g - .88) * 2.2);
  vec3 base = mix(light, dark, uDark);
  if (uRidgeOk > .5) {
    vec3 ink = mix(vec3(.11, .105, .1), vec3(.30, .255, .17), uDark);
    for (int i = 0; i < 3; i++) {
      float k = float(i) * .5;
      float hgt = mix(.74, 1.26, k) * mix(1., 1.34, uTall);
      float y0 = mix(.1, -.3, k) + uTall * mix(.06, -.02, k) - (1. - uTall) * .2;
      float drift = uTime * mix(.0012, .0042, k) + uChapter * mix(.018, .075, k) + float(i) * .37;
      vec2 uv = vec2(q.x / (hgt * 2.334) + drift, (s.y - y0) / hgt);
      float m = (1. - smoothstep(.22, .93, lum(texture2D(tRidge, uv).rgb))) * step(uv.y, 1.);
      base = mix(base, ink, m * mix(.3, .9, k) * mix(1., .55, uDark) * mix(.62, 1., uTall));
      float mist = fbm(q * vec2(.5, 1.5) + vec2(uTime * mix(.004, .009, k) + float(i) * .3, 0.));
      float foot = smoothstep(y0 + hgt * .42, y0 + hgt * .08, s.y);
      base = mix(base, mix(light, dark * 1.2, uDark), foot * smoothstep(.3, .78, mist) * mix(.75, .5, k));
    }
  }
  return base;
}
void main(){
  vec2 s = vUv;
  vec2 q = vec2(s.x * uRatio, s.y);
  float ch = uChapter;
  float n = fbm(q * vec2(.5, 1.4) + vec2(uTime * .004, 0.));
  // ① 도쿄 블루아워
  vec3 c = mix(vec3(.05, .065, .12), vec3(.16, .2, .34), s.y + (n - .5) * .3);
  // ② 구름 위 하늘
  if (ch > .7 && ch < 2.2) {
    vec3 sky = mix(vec3(.972, .925, .835), vec3(.79, .86, .92), smoothstep(.08, .5, s.y));
    sky = mix(sky, vec3(.45, .61, .8), smoothstep(.42, 1.08, s.y));
    float band = smoothstep(.42, .74, n + (.36 - s.y) * .95);
    sky = mix(sky, vec3(1., .985, .955), band * .9);
    c = mix(c, sky, smoothstep(.76, .92, ch));
  }
  // ③ 도착: 밝은 빛
  if (ch > 1.7) c = mix(c, vec3(.955, .935, .895) * (1. + (n - .5) * .08), smoothstep(1.93, 2.05, ch));
  // ④ 괴산 도입, ⑥ 이후: 한지와 먹 능선
  float pa = smoothstep(2.82, 2.96, ch) * (1. - smoothstep(3.62, 3.86, ch)) + smoothstep(4.86, 4.98, ch);
  if (pa > 0.) c = mix(c, paper(s, q), pa);
  // ⑤ 한옥의 저녁
  float dk = smoothstep(3.62, 3.86, ch) * (1. - smoothstep(4.86, 4.98, ch));
  if (dk > 0.) c = mix(c, mix(vec3(.045, .06, .11), vec3(.13, .17, .29), s.y + (n - .5) * .3), dk);
  gl_FragColor = vec4(c, 1.);
}`;

/* 구름 쿼드: 타원 덩어리를 노이즈로 파먹어 가장자리를 만든다. 마우스 잔상이 지나간 곳은 흩어진다 */
export const CLOUD_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export const CLOUD_FRAG = /* glsl */`
uniform sampler2D tTrail;
uniform float uTime, uSeed, uAlpha, uTrailOn;
uniform vec2 uRes, uFlow;
uniform vec3 uColA, uColB;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 s = gl_FragCoord.xy / uRes;
  float tr = uTrailOn > .5 ? texture2D(tTrail, s).r : 0.;
  vec2 p = (vUv + uSeed) * vec2(1.7, .85);
  vec2 push = (vec2(texture2D(tNoise, p * .6).r, texture2D(tNoise, p * .6 + .4).g) - .5) * tr * .22;
  p += push;
  float n = fbm(p * .55 + uFlow * uTime);
  float n2 = fbm(p * 1.35 - uFlow * uTime * 1.6 + n * .35);
  vec2 e = (vUv - .5) * vec2(1.75, 2.05);
  float body = 1. - smoothstep(.12, .98, length(e) + (n - .5) * .85);
  float a = body * smoothstep(.2, .62, n2 * .7 + body * .55);
  a *= uAlpha * (1. - tr * .85);
  if (a < .004) discard;
  vec3 col = mix(uColA, uColB, smoothstep(.28, .8, n2 + (vUv.y - .5) * .7));
  gl_FragColor = vec4(col, a);
}`;

/* 마우스 잔상: 렌더타깃 두 장을 번갈아 쓰며 이전 프레임을 조금 번지게 읽고 감쇠시킨다 */
export const TRAIL_FRAG = /* glsl */`
uniform sampler2D tPrev;
uniform vec2 uPoint, uVel;
uniform float uRatio, uForce, uTime;
varying vec2 vUv;
${NOISE}
void main(){
  float n = texture2D(tNoise, vUv * .8 + uTime * .013).r - .5;
  vec2 o = vec2(.0035) * (1. + n);
  vec2 back = vUv - uVel * .012;
  float prev = (texture2D(tPrev, back + vec2(o.x, 0.)).r + texture2D(tPrev, back - vec2(o.x, 0.)).r
              + texture2D(tPrev, back + vec2(0., o.y)).r + texture2D(tPrev, back - vec2(0., o.y)).r) * .25;
  vec2 d = (vUv - uPoint) * vec2(uRatio, 1.);
  float dot1 = smoothstep(.13, 0., length(d)) * uForce;
  float v = max(prev * .972 - .0015, 0.) + dot1 * .5;
  gl_FragColor = vec4(min(v, 1.), 0., 0., 1.);
}`;

/* 금빛 먼지 */
export const DUST_VERT = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uScale;
varying float vA;
void main(){
  vec3 p = position;
  p.x += sin(uTime * .11 * (.5 + aSeed.x) + aSeed.y * 6.28) * 4.;
  p.y += mod(uTime * (.25 + aSeed.z * .5) + aSeed.w * 60., 60.) - 30.;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vA = (.35 + .65 * sin(uTime * (.6 + aSeed.x) + aSeed.w * 6.28)) * smoothstep(30., 22., abs(p.y));
  gl_PointSize = uScale * (1.2 + aSeed.z * 2.6) * 60. / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
export const DUST_FRAG = /* glsl */`
uniform float uAlpha;
varying float vA;
void main(){
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .05, d) * vA * uAlpha;
  if (a < .004) discard;
  gl_FragColor = vec4(1., .86, .58, a);
}`;
