import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Phase } from '@shared/protocol';

export interface CurtainScene3DProps {
  progress: number;
  visibility: number;
  phase: Phase;
  onWebGLError?: () => void;
}

interface ThemeColorRefs {
  bg: THREE.Color;
  surface: THREE.Color;
  primary: THREE.Color;
  primaryDeep: THREE.Color;
  primaryText: THREE.Color;
  metal: THREE.Color;
  glow: THREE.Color;
}

function readCssColor(styles: CSSStyleDeclaration, token: string, target: THREE.Color): void {
  const value = styles.getPropertyValue(token).trim();
  if (value.length > 0) {
    target.setStyle(value);
  }
}

function syncThemeColors(colors: ThemeColorRefs): void {
  const styles = getComputedStyle(document.documentElement);
  readCssColor(styles, '--curtain-bg', colors.bg);
  readCssColor(styles, '--curtain-surface', colors.surface);
  readCssColor(styles, '--curtain-primary', colors.primary);
  readCssColor(styles, '--curtain-primary-deep', colors.primaryDeep);
  readCssColor(styles, '--curtain-primary-text', colors.primaryText);
  readCssColor(styles, '--curtain-metal', colors.metal);
  readCssColor(styles, '--curtain-glow', colors.glow);
}

const CURTAIN_VERTEX_SHADER = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uSide;
  uniform vec2 uSize;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vFoldDepth;
  varying float vSeamDist;

  vec3 displaceCurtain(vec2 uvCoord, out float foldVal) {
    // s = 0 at outer wing (pinned), s = 1 at center leading edge
    float s = uSide < 0.0 ? uvCoord.x : (1.0 - uvCoord.x);
    // h = 0 at top rod, h = 1 at bottom hem
    float h = 1.0 - uvCoord.y;

    // Heavy velvet inertia lag on lower hem + hourglass tie-back catenary curve
    float hemProgress = smoothstep(0.0, 1.0, clamp(uProgress * 1.06 - 0.06 * h, 0.0, 1.0));
    float topGather = mix(1.0, 0.16, uProgress);
    float waistGather = mix(1.0, 0.11, uProgress);
    float hemGather = mix(1.0, 0.18, hemProgress);

    float upperSpan = mix(topGather, waistGather, smoothstep(0.0, 0.56, h));
    float spanAtH = mix(upperSpan, hemGather, smoothstep(0.56, 1.0, h));

    // Damped settle sway near completion of draw
    float settleMask = smoothstep(0.68, 0.92, uProgress) * (1.0 - smoothstep(0.95, 1.0, uProgress));
    float settleOsc = sin(uTime * 3.8 - h * 1.4) * settleMask * 0.016 * h * s;

    // Eliminate center gap when closed
    float closedOverlap = (1.0 - smoothstep(0.0, 0.25, uProgress)) * 0.032;
    float distFromOuter = s * (spanAtH + closedOverlap);
    float worldX = uSide * (uSize.x - distFromOuter * uSize.x) + uSide * settleOsc * uSize.x;

    // Subtle hem lift as fabric gathers toward wings
    float hemLift = uProgress * 0.055 * uSize.y * pow(h, 1.2) * s;
    float worldY = (uvCoord.y - 0.5) * uSize.y + hemLift;

    // Uneven multi-harmonic vertical pleats compressing as curtains gather
    float freq = mix(14.0, 26.0, uProgress);
    float phaseShift = uSide * 0.7;
    float p1 = sin(s * freq * 3.14159265 + phaseShift);
    float p2 = sin(s * (freq * 1.93 + 1.2) * 3.14159265 + 1.15);
    float p3 = sin(s * 5.3 * 3.14159265 + phaseShift * 0.5);
    float pleatWave = p1 * 0.62 + p2 * 0.25 + p3 * 0.13;

    // Pin top header to rings, full drape depth below
    float headerPin = 0.18 + 0.82 * smoothstep(0.0, 0.14, h);
    float pleatAmp = mix(0.11, 0.20, uProgress) * headerPin;

    // Mid-sweep outward air billow + gentle idle air sway pinned at top
    float airBillow = sin(3.14159265 * uProgress) * 0.14 * sin(h * 3.14159265) * (0.25 + 0.75 * s);
    float idleWeight = (h * h) * (1.0 - 0.78 * uProgress);
    float sway = (
      sin(uTime * 0.82 + s * 4.2 + uSide) * 0.030 +
      sin(uTime * 1.38 + s * 7.6) * 0.012
    ) * idleWeight;

    // Dedicated Z separation along closed overlap so left drape overlaps cleanly in front of right
    float seamZOffset = -uSide * 0.065 * (1.0 - smoothstep(0.0, 0.2, uProgress));
    float worldZ = pleatWave * pleatAmp + sway + airBillow + seamZOffset;

    foldVal = pleatWave;
    return vec3(worldX, worldY, worldZ);
  }

  void main() {
    vUv = uv;
    vSeamDist = uSide < 0.0 ? uv.x : (1.0 - uv.x);

    float foldCenter = 0.0;
    vec3 displaced = displaceCurtain(uv, foldCenter);

    float eps = 0.007;
    float fU = 0.0;
    float fV = 0.0;
    vec3 pU = displaceCurtain(uv + vec2(eps, 0.0), fU);
    vec3 pV = displaceCurtain(uv + vec2(0.0, eps), fV);

    vec3 tangentU = pU - displaced;
    vec3 tangentV = pV - displaced;
    vec3 computedNormal = normalize(cross(tangentU, tangentV));
    if (computedNormal.z < 0.0) {
      computedNormal = -computedNormal;
    }

    vec4 mvPosition = viewMatrix * modelMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPosition.xyz;
    vNormalView = normalize(normalMatrix * computedNormal);
    vFoldDepth = foldCenter;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uPrimaryDeep;
  uniform vec3 uPrimaryText;
  uniform vec3 uMetal;
  uniform vec3 uGlow;
  uniform float uProgress;
  uniform float uVisibility;
  uniform float uTime;
  uniform float uSide;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vFoldDepth;
  varying float vSeamDist;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);

    // Rich darkened velvet pile with crevice AO in deep fold troughs
    float foldCrevice = pow(smoothstep(-0.95, 0.78, vFoldDepth), 1.35);
    vec3 velvetBase = mix(uPrimaryDeep * 0.44, uPrimary * 0.66, foldCrevice);

    // Key theatrical overhead light + warm side fill
    vec3 L1 = normalize(vec3(0.28, 0.85, 0.65));
    vec3 L2 = normalize(vec3(-0.35, 0.65, 0.55));
    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);

    // Two-lobe velvet grazing Fresnel sheen along fold ridges
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnelBroad = pow(1.0 - ndotv, 2.2);
    float fresnelRim = pow(1.0 - ndotv, 4.5);
    vec3 sheenColor = mix(uPrimary, uPrimaryText, 0.6);

    // Sweeping spotlights during opening (0 -> 0.35)
    float sweepEnvelope = smoothstep(0.0, 0.06, uProgress) * (1.0 - smoothstep(0.22, 0.44, uProgress));
    float sweepCenter = mix(0.25, 0.78, clamp(uProgress / 0.35, 0.0, 1.0));
    float spotDistL = distance(vUv, vec2(sweepCenter, 0.55));
    float spotDistR = distance(vUv, vec2(1.0 - sweepCenter, 0.55));
    float sweepLight = (exp(-spotDistL * spotDistL * 14.0) + exp(-spotDistR * spotDistR * 14.0)) * sweepEnvelope;

    // Gentle standing spotlight pool when closed
    float closedPool = exp(-pow((vUv.y - 0.48) * 1.9, 2.0)) * (1.0 - uProgress * 0.65);

    // Cast shadow from overhead valance onto top edge
    float valanceShadow = 1.0 - 0.55 * smoothstep(0.86, 0.98, vUv.y);

    vec3 color = velvetBase * (0.38 + 0.55 * diff1 + 0.30 * diff2) * valanceShadow;
    color += sheenColor * (fresnelBroad * 0.42 + fresnelRim * 0.38) * (0.4 + 0.4 * foldCrevice);
    color += uGlow * closedPool * 0.14;
    color += mix(uGlow, uPrimaryText, 0.5) * sweepLight * 0.52;

    // Subtle vertical woven micro-sheen
    float weave = sin(vUv.x * 460.0 + uSide) * 0.015;
    color += velvetBase * weave;

    // Metallic leading-edge center trim & bottom bullion fringe
    float seamTrim = smoothstep(0.985, 0.996, vSeamDist);
    float bottomBand = 1.0 - smoothstep(0.014, 0.028, vUv.y);
    float trimMask = clamp(seamTrim + bottomBand, 0.0, 1.0);
    float bullion = 0.78 + 0.22 * sin(vUv.y * 190.0 + vUv.x * 160.0 + uTime * 0.4);
    vec3 metalShade = uMetal * bullion * (0.65 + 0.45 * diff1 + 0.35 * fresnelBroad);

    color = mix(color, metalShade, trimMask * 0.92);

    gl_FragColor = vec4(color, uVisibility);
  }
`;

const VALANCE_VERTEX_SHADER = /* glsl */ `
  uniform vec2 uSize;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vFold;
  varying float vBottomEdge;

  vec3 displaceValance(vec2 uvCoord, out float foldVal, out float archMask) {
    // 3 theatrical scalloped arches across the proscenium width
    float arch = 0.5 + 0.5 * cos(uvCoord.x * 6.0 * 3.14159265);
    float scallopRise = arch * 0.28;
    float localY = mix(scallopRise, 1.0, uvCoord.y);

    float worldX = (uvCoord.x - 0.5) * uSize.x;
    float worldY = (localY - 0.5) * uSize.y;

    float pleat = sin(uvCoord.x * 34.0 * 3.14159265) * 0.72 + sin(uvCoord.x * 68.0 * 3.14159265) * 0.28;
    float amp = 0.065 * (0.35 + 0.65 * (1.0 - uvCoord.y));
    float worldZ = pleat * amp;

    foldVal = pleat;
    archMask = uvCoord.y;
    return vec3(worldX, worldY, worldZ);
  }

  void main() {
    vUv = uv;
    float foldVal = 0.0;
    float archMask = 0.0;
    vec3 pos = displaceValance(uv, foldVal, archMask);

    float eps = 0.008;
    float fU = 0.0;
    float fV = 0.0;
    float aU = 0.0;
    float aV = 0.0;
    vec3 pU = displaceValance(uv + vec2(eps, 0.0), fU, aU);
    vec3 pV = displaceValance(uv + vec2(0.0, eps), fV, aV);

    vec3 n = normalize(cross(pU - pos, pV - pos));
    if (n.z < 0.0) n = -n;

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * n);
    vFold = foldVal;
    vBottomEdge = archMask;

    gl_Position = projectionMatrix * mvPos;
  }
`;

const VALANCE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimary;
  uniform vec3 uPrimaryDeep;
  uniform vec3 uPrimaryText;
  uniform vec3 uMetal;
  uniform float uVisibility;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying float vFold;
  varying float vBottomEdge;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);

    float foldCrevice = smoothstep(-0.9, 0.8, vFold);
    vec3 velvet = mix(uPrimaryDeep * 0.42, uPrimary * 0.62, foldCrevice);

    vec3 L = normalize(vec3(0.2, 0.85, 0.65));
    float diff = max(dot(N, L), 0.0);
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);

    vec3 color = velvet * (0.45 + 0.55 * diff) + mix(uPrimary, uPrimaryText, 0.5) * fresnel * 0.42;

    float trim = 1.0 - smoothstep(0.04, 0.11, vBottomEdge);
    float bullion = 0.8 + 0.2 * sin(vUv.x * 240.0);
    color = mix(color, uMetal * bullion * (0.7 + 0.4 * diff), trim * 0.94);

    gl_FragColor = vec4(color, uVisibility);
  }
`;

const SPOTLIGHT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vUv = uv;
    vec4 mvPos = viewMatrix * modelMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPOTLIGHT_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uGlow;
  uniform float uIntensity;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float edgeSoft = pow(abs(dot(N, V)), 1.6);
    float verticalFade = smoothstep(0.0, 0.75, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float alpha = edgeSoft * verticalFade * uIntensity;
    gl_FragColor = vec4(uGlow, alpha);
  }
`;

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.x += sin(uTime * 0.28 + aPhase) * 0.14;
    pos.y += mod(uTime * 0.045 + aPhase, 3.6) - 1.8;
    pos.z += cos(uTime * 0.22 + aPhase * 1.3) * 0.08;

    vec4 mvPos = viewMatrix * modelMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (5.2 / max(1.0, -mvPos.z));
    vAlpha = uOpacity * (0.45 + 0.55 * sin(uTime * 0.9 + aPhase * 3.1));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uMetal;
  varying float vAlpha;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    float softCircle = smoothstep(0.5, 0.05, dist);
    gl_FragColor = vec4(uMetal, softCircle * vAlpha);
  }
`;

const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uBg;
  uniform vec3 uSurface;
  uniform float uAlpha;
  varying vec2 vUv;

  void main() {
    float radial = distance(vUv, vec2(0.5, 0.48));
    float vignette = smoothstep(0.15, 0.88, radial);
    vec3 color = mix(uSurface, uBg, vignette);
    gl_FragColor = vec4(color, uAlpha);
  }
`;

function createFinialGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.055),
    new THREE.Vector2(0.044, -0.055),
    new THREE.Vector2(0.048, -0.032),
    new THREE.Vector2(0.034, -0.015),
    new THREE.Vector2(0.062, 0.018),
    new THREE.Vector2(0.068, 0.055),
    new THREE.Vector2(0.044, 0.098),
    new THREE.Vector2(0.018, 0.138),
    new THREE.Vector2(0.0, 0.165),
  ];
  return new THREE.LatheGeometry(points, 24);
}

const RINGS_PER_PANEL = 12;
const TOTAL_RINGS = RINGS_PER_PANEL * 2;

export function CurtainScene3D({
  progress,
  visibility,
  phase,
  onWebGLError,
}: CurtainScene3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(progress);
  const visibilityRef = useRef(visibility);
  const phaseRef = useRef(phase);
  const onWebGLErrorRef = useRef(onWebGLError);

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const clampedVisibility = Math.max(0, Math.min(1, visibility));
  const active = clampedVisibility > 0.001 && phase !== 'problems';

  useEffect(() => {
    progressRef.current = clampedProgress;
    visibilityRef.current = clampedVisibility;
    phaseRef.current = phase;
    onWebGLErrorRef.current = onWebGLError;
  }, [clampedProgress, clampedVisibility, phase, onWebGLError]);

  useEffect(() => {
    if (!active) {
      return;
    }

    const container = containerRef.current;
    if (!container) {
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebGLErrorRef.current?.();
      return;
    }

    const clearColor = new THREE.Color();
    renderer.setClearColor(clearColor, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'block h-full w-full';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 30);
    camera.position.set(0, 0, 6.2);

    const colors: ThemeColorRefs = {
      bg: new THREE.Color(),
      surface: new THREE.Color(),
      primary: new THREE.Color(),
      primaryDeep: new THREE.Color(),
      primaryText: new THREE.Color(),
      metal: new THREE.Color(),
      glow: new THREE.Color(),
    };
    syncThemeColors(colors);

    // Stage dark vignette backdrop behind curtains (clears smoothly 0.15 -> 0.85)
    const backdropGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const backdropUniforms = {
      uBg: { value: colors.bg },
      uSurface: { value: colors.surface },
      uAlpha: { value: 1.0 },
    };
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: backdropUniforms,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, -0.65);
    scene.add(backdropMesh);

    // Higher-res subdivided procedural velvet curtain panels (128 x 80)
    const panelGeo = new THREE.PlaneGeometry(1, 1, 128, 80);
    const panelSize = new THREE.Vector2(3.6, 4.4);

    const createPanelUniforms = (side: -1 | 1) => ({
      uProgress: { value: progressRef.current },
      uVisibility: { value: visibilityRef.current },
      uTime: { value: 0 },
      uSide: { value: side },
      uSize: { value: panelSize },
      uPrimary: { value: colors.primary },
      uPrimaryDeep: { value: colors.primaryDeep },
      uPrimaryText: { value: colors.primaryText },
      uMetal: { value: colors.metal },
      uGlow: { value: colors.glow },
    });

    const leftUniforms = createPanelUniforms(-1);
    const rightUniforms = createPanelUniforms(1);
    const leftMat = new THREE.ShaderMaterial({
      vertexShader: CURTAIN_VERTEX_SHADER,
      fragmentShader: CURTAIN_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      uniforms: leftUniforms,
    });
    const rightMat = new THREE.ShaderMaterial({
      vertexShader: CURTAIN_VERTEX_SHADER,
      fragmentShader: CURTAIN_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      uniforms: rightUniforms,
    });
    const leftCurtain = new THREE.Mesh(panelGeo, leftMat);
    const rightCurtain = new THREE.Mesh(panelGeo, rightMat);
    scene.add(leftCurtain, rightCurtain);

    // Overhead scalloped velvet pelmet / valance
    const valanceGeo = new THREE.PlaneGeometry(1, 1, 96, 16);
    const valanceSize = new THREE.Vector2(7.6, 0.55);
    const valanceUniforms = {
      uSize: { value: valanceSize },
      uPrimary: { value: colors.primary },
      uPrimaryDeep: { value: colors.primaryDeep },
      uPrimaryText: { value: colors.primaryText },
      uMetal: { value: colors.metal },
      uVisibility: { value: visibilityRef.current },
    };
    const valanceMat = new THREE.ShaderMaterial({
      vertexShader: VALANCE_VERTEX_SHADER,
      fragmentShader: VALANCE_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: true,
      depthTest: true,
      uniforms: valanceUniforms,
    });
    const valanceMesh = new THREE.Mesh(valanceGeo, valanceMat);
    scene.add(valanceMesh);

    // Proscenium lighting + metallic rod, finials, 24 sliding rings & tie-back cords
    const ambientLight = new THREE.AmbientLight(colors.metal, 1.2);
    const keyLight = new THREE.DirectionalLight(colors.metal, 2.4);
    keyLight.position.set(1.5, 4.0, 5.0);
    scene.add(ambientLight, keyLight);

    const metalMat = new THREE.MeshStandardMaterial({
      color: colors.metal,
      metalness: 0.85,
      roughness: 0.25,
      transparent: true,
      opacity: visibilityRef.current,
    });

    const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 20);
    const rodMesh = new THREE.Mesh(rodGeo, metalMat);
    rodMesh.rotation.z = Math.PI / 2;
    scene.add(rodMesh);

    const finialGeo = createFinialGeometry();
    const leftFinial = new THREE.Mesh(finialGeo, metalMat);
    leftFinial.rotation.z = Math.PI / 2;
    const rightFinial = new THREE.Mesh(finialGeo, metalMat);
    rightFinial.rotation.z = -Math.PI / 2;
    scene.add(leftFinial, rightFinial);

    const ringGeo = new THREE.TorusGeometry(0.044, 0.011, 10, 20);
    const instancedRings = new THREE.InstancedMesh(ringGeo, metalMat, TOTAL_RINGS);
    instancedRings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(instancedRings);

    const tieBackGeo = new THREE.TorusGeometry(1, 0.042, 12, 32, Math.PI * 1.12);
    const tieBackMat = new THREE.MeshStandardMaterial({
      color: colors.metal,
      metalness: 0.82,
      roughness: 0.28,
      transparent: true,
      opacity: 0,
    });
    const leftTieBack = new THREE.Mesh(tieBackGeo, tieBackMat);
    const rightTieBack = new THREE.Mesh(tieBackGeo, tieBackMat);
    leftTieBack.rotation.x = Math.PI * 0.5;
    leftTieBack.rotation.z = -Math.PI * 0.06;
    rightTieBack.rotation.x = Math.PI * 0.5;
    rightTieBack.rotation.z = -Math.PI * 0.06;
    scene.add(leftTieBack, rightTieBack);

    // Two additive spotlight cones
    const coneGeo = new THREE.ConeGeometry(1.15, 5.2, 32, 1, true);
    const createConeUniforms = () => ({
      uGlow: { value: colors.glow },
      uIntensity: { value: 0.16 },
    });
    const leftConeUniforms = createConeUniforms();
    const rightConeUniforms = createConeUniforms();
    const createConeMat = (uniforms: ReturnType<typeof createConeUniforms>) =>
      new THREE.ShaderMaterial({
        vertexShader: SPOTLIGHT_VERTEX_SHADER,
        fragmentShader: SPOTLIGHT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms,
      });

    const leftConeMat = createConeMat(leftConeUniforms);
    const rightConeMat = createConeMat(rightConeUniforms);
    const leftCone = new THREE.Mesh(coneGeo, leftConeMat);
    const rightCone = new THREE.Mesh(coneGeo, rightConeMat);
    leftCone.rotation.z = -0.26;
    rightCone.rotation.z = 0.26;
    scene.add(leftCone, rightCone);

    // ~140 floating dust particles with soft circular shader
    const dustCount = 140;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSizes = new Float32Array(dustCount);
    const dustPhases = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 9.0;
      dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 4.4;
      dustPositions[i * 3 + 2] = 0.35 + Math.random() * 1.4;
      dustSizes[i] = 10 + Math.random() * 16;
      dustPhases[i] = Math.random() * Math.PI * 2;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));

    const dustUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.35 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uMetal: { value: colors.metal },
    };
    const dustMat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: dustUniforms,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    let layoutHalfW = 3.6;
    let layoutRodY = 1.92;
    const ringMatrix = new THREE.Matrix4();
    const ringPos = new THREE.Vector3();
    const ringQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    const ringScale = new THREE.Vector3(1, 1, 1);

    const updateRings = (p: number) => {
      const topGather = THREE.MathUtils.lerp(1.0, 0.16, p);
      const closedOverlap = (1.0 - THREE.MathUtils.smoothstep(p, 0.0, 0.25)) * 0.032;
      let idx = 0;
      for (const side of [-1, 1] as const) {
        for (let i = 0; i < RINGS_PER_PANEL; i++) {
          const s = i / (RINGS_PER_PANEL - 1);
          const distFromOuter = s * (topGather + closedOverlap);
          const x = side * (layoutHalfW - distFromOuter * layoutHalfW);
          ringPos.set(x, layoutRodY, 0.14);
          ringMatrix.compose(ringPos, ringQuat, ringScale);
          instancedRings.setMatrixAt(idx++, ringMatrix);
        }
      }
      instancedRings.instanceMatrix.needsUpdate = true;
    };

    const updateLayout = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const aspect = width / height;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();

      const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      const visibleWidth = visibleHeight * aspect;

      const halfW = visibleWidth * 0.52;
      const stageH = visibleHeight * 1.05;
      layoutHalfW = halfW;
      panelSize.set(halfW, stageH);

      backdropMesh.scale.set(visibleWidth * 1.25, visibleHeight * 1.25, 1);

      // Visible proscenium rod + finials inside frame
      layoutRodY = stageH * 0.435;
      rodMesh.scale.set(1, visibleWidth * 0.94, 1);
      rodMesh.position.set(0, layoutRodY, 0.14);

      leftFinial.position.set(-visibleWidth * 0.468, layoutRodY, 0.14);
      rightFinial.position.set(visibleWidth * 0.468, layoutRodY, 0.14);

      // Overhead scalloped pelmet / valance across top ~12%
      valanceSize.set(visibleWidth * 1.04, stageH * 0.13);
      valanceMesh.position.set(0, stageH * 0.432, 0.25);

      // Metallic tie-back arcs hugging cinched waist of side wing bundles
      const waistY = -stageH * 0.055;
      const tieRadius = Math.max(0.14, visibleWidth * 0.044);
      leftTieBack.position.set(-visibleWidth * 0.492, waistY, 0.08);
      leftTieBack.scale.set(tieRadius, tieRadius * 0.72, 1);
      rightTieBack.position.set(visibleWidth * 0.492, waistY, 0.08);
      rightTieBack.scale.set(tieRadius, tieRadius * 0.72, 1);

      leftCone.position.set(-visibleWidth * 0.24, stageH * 0.08, 0.72);
      rightCone.position.set(visibleWidth * 0.24, stageH * 0.08, 0.72);

      dustUniforms.uPixelRatio.value = renderer.getPixelRatio();
      updateRings(progressRef.current);
    };

    updateLayout();

    const resizeObserver = new ResizeObserver(updateLayout);
    resizeObserver.observe(container);

    // Watch live data-theme changes on <html>
    const mutationObserver = new MutationObserver(() => {
      syncThemeColors(colors);
      ambientLight.color.copy(colors.metal);
      keyLight.color.copy(colors.metal);
      metalMat.color.copy(colors.metal);
      tieBackMat.color.copy(colors.metal);
    });
    mutationObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      onWebGLErrorRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    let rafId = 0;
    const startMs = performance.now();

    const renderFrame = (nowMs: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }

      const elapsedSec = (nowMs - startMs) * 0.001;
      const p = progressRef.current;
      const v = visibilityRef.current;

      leftUniforms.uProgress.value = p;
      leftUniforms.uVisibility.value = v;
      leftUniforms.uTime.value = elapsedSec;
      rightUniforms.uProgress.value = p;
      rightUniforms.uVisibility.value = v;
      rightUniforms.uTime.value = elapsedSec;

      valanceUniforms.uVisibility.value = v;
      metalMat.opacity = v;

      // Update 24 sliding rings along the rod to track top pleat attachments
      updateRings(p);

      // Tie-back cords fade in smoothly as side wing bundles cinch (0.35 -> 0.85), fade out with v
      tieBackMat.opacity = THREE.MathUtils.smoothstep(p, 0.35, 0.85) * v;

      // Backdrop dark vignette clears smoothly from progress 0.15 -> 0.85
      const clearT = THREE.MathUtils.smoothstep(p, 0.15, 0.85);
      backdropUniforms.uAlpha.value = (1.0 - clearT) * v;

      // Spotlights dim cleanly as curtains open, sweeping subtly in 0 -> 0.25
      const coneFade = 1.0 - THREE.MathUtils.smoothstep(p, 0.1, 0.75);
      const sweepBurst = THREE.MathUtils.smoothstep(p, 0.0, 0.08) * (1.0 - THREE.MathUtils.smoothstep(p, 0.22, 0.45));
      const coneIntensity = (0.15 + sweepBurst * 0.12) * coneFade * v;
      leftConeUniforms.uIntensity.value = coneIntensity;
      rightConeUniforms.uIntensity.value = coneIntensity;

      const sweepAngle = Math.sin(elapsedSec * 0.45) * 0.04 + sweepBurst * 0.14;
      leftCone.rotation.z = -0.26 + sweepAngle;
      rightCone.rotation.z = 0.26 - sweepAngle;

      // Dust fades out smoothly as stage brightens
      dustUniforms.uTime.value = elapsedSec;
      dustUniforms.uOpacity.value = 0.34 * (1.0 - THREE.MathUtils.smoothstep(p, 0.2, 0.8)) * v;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (rafId === 0) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      backdropGeo.dispose();
      backdropMat.dispose();
      panelGeo.dispose();
      leftMat.dispose();
      rightMat.dispose();
      valanceGeo.dispose();
      valanceMat.dispose();
      rodGeo.dispose();
      finialGeo.dispose();
      ringGeo.dispose();
      instancedRings.dispose();
      metalMat.dispose();
      tieBackGeo.dispose();
      tieBackMat.dispose();
      coneGeo.dispose();
      leftConeMat.dispose();
      rightConeMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();

      renderer.forceContextLoss();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [active]);

  if (!active) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 h-full w-full overflow-hidden"
    />
  );
}
