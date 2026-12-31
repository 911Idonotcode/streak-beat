// The topographic map lines behind cards with no photo.

/** Made-up hills, always the same ones: [across, down, width, height of the hill]. */
const HILLS = [
  [0.86, 0.17, 0.3, 1], [0.6, 0.33, 0.24, 0.55], [0.1, 0.24, 0.26, 0.5], [1.02, 0.56, 0.3, 0.7],
  [0.3, 0.62, 0.32, 0.65], [0.72, 0.86, 0.3, 0.75], [0.04, 0.98, 0.28, 0.6], [0.4, 0.02, 0.22, -0.45],
]
const made = new Map<number, [Path2D, Path2D]>() // worked out once for each card shape
function lines(W: number, H: number): [Path2D, Path2D] {
  const ready = made.get(H)
  if (ready) return ready
  const step = 12
  const cols = Math.ceil(W / step)
  const rows = Math.ceil(H / step)
  const height = (x: number, y: number) => {
    let z = 0.07 * Math.sin(x * 9 + y * 4) + 0.06 * Math.sin(y * 11 - x * 5) + 0.03 * Math.sin(x * 23 + y * 17)
    for (const [hx, hy, r, h] of HILLS) z += h * Math.exp(-((x - hx) ** 2 + ((y - hy) * (H / W)) ** 2) / (2 * r * r * 0.55))
    return z * 15
  }
  const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => height((i * step) / W, (j * step) / H)))
  const thin = new Path2D()
  const thick = new Path2D() // every fifth line, as on a paper map
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const c = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
      for (let level = Math.ceil(Math.min(...c)); level <= Math.max(...c); level++) {
        // where this level crosses each side of the square
        const p: [number, number][] = []
        const cross = (a: number, b: number, x0: number, y0: number, x1: number, y1: number) => {
          if (a < level === b < level) return
          const t = (level - a) / (b - a)
          p.push([(i + x0 + (x1 - x0) * t) * step, (j + y0 + (y1 - y0) * t) * step])
        }
        cross(c[0], c[1], 0, 0, 1, 0)
        cross(c[1], c[2], 1, 0, 1, 1)
        cross(c[2], c[3], 1, 1, 0, 1)
        cross(c[3], c[0], 0, 1, 0, 0)
        const path = level % 5 ? thin : thick
        for (let k = 0; k + 1 < p.length; k += 2) {
          path.moveTo(...p[k])
          path.lineTo(...p[k + 1])
        }
      }
    }
  }
  made.set(H, [thin, thick])
  return [thin, thick]
}

export function contours(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const [thin, thick] = lines(W, H)
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(255,178,125,.34)'
  ctx.lineWidth = 2
  ctx.stroke(thin)
  ctx.strokeStyle = 'rgba(255,178,125,.6)'
  ctx.lineWidth = 3.5
  ctx.stroke(thick)
}
