import { KEEPER_STRIDE, ShotRecord } from '../sim/shot';

/** Interpolated read of a strided Float32Array at playback time t. Writes into out. */
export function sample(rec: ShotRecord, arr: Float32Array, stride: number, t: number, out: number[]) {
  const f = Math.max(0, Math.min(rec.frames - 1, t * rec.fps));
  const i0 = Math.floor(f);
  const i1 = Math.min(rec.frames - 1, i0 + 1);
  const a = f - i0;
  for (let k = 0; k < stride; k++) {
    out[k] = arr[i0 * stride + k] * (1 - a) + arr[i1 * stride + k] * a;
  }
  return out;
}

const tmp3 = [0, 0, 0];
export function ballAt(rec: ShotRecord, t: number, out = tmp3) {
  return sample(rec, rec.ball, 3, t, out);
}

const tmpK = new Array(KEEPER_STRIDE).fill(0);
export function keeperAt(rec: ShotRecord, t: number, out = tmpK) {
  sample(rec, rec.keeper, KEEPER_STRIDE, t, out);
  // Mode is discrete: take the nearer frame's.
  const f = Math.round(Math.max(0, Math.min(rec.frames - 1, t * rec.fps)));
  out[7] = rec.keeper[f * KEEPER_STRIDE + 7];
  return out;
}

export function wallAt(rec: ShotRecord, t: number) {
  const f = Math.max(0, Math.min(rec.frames - 1, t * rec.fps));
  const i0 = Math.floor(f);
  const i1 = Math.min(rec.frames - 1, i0 + 1);
  const a = f - i0;
  return rec.wallH[i0] * (1 - a) + rec.wallH[i1] * a;
}
