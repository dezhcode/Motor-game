/** Bound fill-rate on dense phone screens while keeping HTML HUD text at native resolution. */
export function renderResolution(width:number,height:number,dpr:number):number {
  const pixels=Math.max(1,width*height);
  return Math.max(.75,Math.min(dpr,1.5,Math.sqrt(1_500_000/pixels)));
}

export type GraphicsQuality = 'low' | 'balanced' | 'high';

/** Give character art a sharper world canvas on phones without running at full 3× DPR. */
export function worldRenderResolution(width: number, height: number, dpr: number, quality: GraphicsQuality = 'high'): number {
  const pixels = Math.max(1, width * height);
  const budget = quality === 'low' ? 850_000 : quality === 'balanced' ? 1_550_000 : 1_900_000;
  const limit = quality === 'low' ? 1.25 : quality === 'balanced' ? 1.85 : 2;
  return Math.max(.75, Math.min(dpr, limit, Math.sqrt(budget / pixels)));
}
