import type { GraphicsQuality } from '@poe/shared';

export interface QualityProfile {
  tier: 'ultra_low' | 'low' | 'medium' | 'high';
  maxPixelRatio: number;
  renderScale: number;
  enableShadows: boolean;
  shadowMapSize: number;
  envIntensity: number;
  enableEnvMap: boolean;
  enableInteriorPointLight: boolean;
  showShowcaseToys: boolean;
  antialias: boolean;
  idleThrottleMs: number;
  gpuRenderer: string;
  isSoftwareRenderer: boolean;
  hardwareAccelerated: boolean;
}

export function detectGpuRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): {
  renderer: string;
  isSoftware: boolean;
  hardwareAccelerated: boolean;
} {
  if (!gl) {
    return { renderer: 'Unavailable', isSoftware: true, hardwareAccelerated: false };
  }
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = ext
    ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || 'WebGL2 Renderer')
    : String(gl.getParameter(gl.RENDERER) || 'WebGL2 Renderer');
  const lower = raw.toLowerCase();
  const isSoftware =
    lower.includes('swiftshader') ||
    lower.includes('llvmpipe') ||
    lower.includes('softpipe') ||
    lower.includes('microsoft basic render');
  return {
    renderer: raw,
    isSoftware,
    hardwareAccelerated: !isSoftware,
  };
}

export function resolveQualityProfile(
  requested: GraphicsQuality,
  gpuInfo: { renderer: string; isSoftware: boolean; hardwareAccelerated: boolean }
): QualityProfile {
  let tier: QualityProfile['tier'] = 'medium';

  if (requested === 'ultra_low' || requested === 'low' || requested === 'medium' || requested === 'high') {
    tier = requested;
  } else {
    const lower = gpuInfo.renderer.toLowerCase();
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const isLowIntegrated =
      lower.includes('intel(r) hd') ||
      lower.includes('intel hd') ||
      lower.includes('uhd graphics 6') ||
      cores <= 4;
    const isDedicatedOrStrong =
      lower.includes('nvidia') ||
      lower.includes('geforce') ||
      lower.includes('radeon') ||
      lower.includes('apple m') ||
      lower.includes('iris xe');

    if (gpuInfo.isSoftware) tier = 'ultra_low';
    else if (isLowIntegrated) tier = 'low';
    else if (isDedicatedOrStrong && cores >= 6) tier = 'high';
    else tier = 'medium';
  }

  if (tier === 'ultra_low') {
    return {
      tier: 'ultra_low',
      maxPixelRatio: 1.0,
      renderScale: 0.72,
      enableShadows: false,
      shadowMapSize: 512,
      envIntensity: 0.0,
      enableEnvMap: false,
      enableInteriorPointLight: false,
      showShowcaseToys: false,
      antialias: false,
      idleThrottleMs: 80,
      gpuRenderer: gpuInfo.renderer,
      isSoftwareRenderer: gpuInfo.isSoftware,
      hardwareAccelerated: gpuInfo.hardwareAccelerated,
    };
  }
  if (tier === 'low') {
    return {
      tier: 'low',
      maxPixelRatio: 1.0,
      renderScale: 0.85,
      enableShadows: false,
      shadowMapSize: 512,
      envIntensity: 0.85,
      enableEnvMap: true,
      enableInteriorPointLight: true,
      showShowcaseToys: true,
      antialias: false,
      idleThrottleMs: 50,
      gpuRenderer: gpuInfo.renderer,
      isSoftwareRenderer: gpuInfo.isSoftware,
      hardwareAccelerated: gpuInfo.hardwareAccelerated,
    };
  }
  if (tier === 'high') {
    return {
      tier: 'high',
      maxPixelRatio: 1.75,
      renderScale: 1.0,
      enableShadows: true,
      shadowMapSize: 1024,
      envIntensity: 1.15,
      enableEnvMap: true,
      enableInteriorPointLight: true,
      showShowcaseToys: true,
      antialias: true,
      idleThrottleMs: 0,
      gpuRenderer: gpuInfo.renderer,
      isSoftwareRenderer: gpuInfo.isSoftware,
      hardwareAccelerated: gpuInfo.hardwareAccelerated,
    };
  }
  return {
    tier: 'medium',
    maxPixelRatio: 1.25,
    renderScale: 1.0,
    enableShadows: true,
    shadowMapSize: 512,
    envIntensity: 1.0,
    enableEnvMap: true,
    enableInteriorPointLight: true,
    showShowcaseToys: true,
    antialias: true,
    idleThrottleMs: 0,
    gpuRenderer: gpuInfo.renderer,
    isSoftwareRenderer: gpuInfo.isSoftware,
    hardwareAccelerated: gpuInfo.hardwareAccelerated,
  };
}
