// Blue-phosphor ramp (the colour map spectrograms use), as an RGBA lookup table.
// Alpha rises with intensity so quiet noise lets the page show through.
const STOPS: [number, [number, number, number]][] = [
  [0.0, [14, 17, 22]],
  [0.15, [26, 44, 110]],
  [0.32, [42, 82, 205]],
  [0.5, [72, 120, 246]],
  [0.68, [132, 166, 255]],
  [0.85, [202, 215, 255]],
  [1.0, [250, 251, 255]],
]

function alphaAt(t: number, alphaFrom: number, alphaTo: number): number {
  const a = Math.min(1, Math.max(0, (t - alphaFrom) / (alphaTo - alphaFrom)))
  return a * a * (3 - 2 * a) * 255
}

export function buildSignalLUT(alphaFrom = 0.03, alphaTo = 0.42): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let k = 0
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++
    const [t0, c0] = STOPS[k]
    const [t1, c1] = STOPS[k + 1]
    const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
    const a = Math.min(1, Math.max(0, (t - alphaFrom) / (alphaTo - alphaFrom)))
    lut[i * 4] = c0[0] + (c1[0] - c0[0]) * u
    lut[i * 4 + 1] = c0[1] + (c1[1] - c0[1]) * u
    lut[i * 4 + 2] = c0[2] + (c1[2] - c0[2]) * u
    lut[i * 4 + 3] = a * a * (3 - 2 * a) * 255
  }
  return lut
}

/** Same alpha curve, colour ramping from white at 70% to pure white: for drawing on a coloured field. */
export function buildWhiteLUT(alphaFrom = 0.03, alphaTo = 0.42): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    const c = 178.5 + 76.5 * t
    lut[i * 4] = c
    lut[i * 4 + 1] = c
    lut[i * 4 + 2] = c
    lut[i * 4 + 3] = alphaAt(t, alphaFrom, alphaTo)
  }
  return lut
}
