/**
 * The bend in a pane of glass, as an SVG displacement map: red moves a pixel sideways, green moves
 * it up or down, and 128 leaves it alone. The middle is flat and the last `bezel` pixels curve in
 * like the rim of a thick lens.
 */
export function rimPixels(width: number, height: number, radius: number, bezel: number) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  const r = Math.min(radius, width / 2, height / 2)
  for (let row = 0, k = 0; row < height; row++) {
    for (let col = 0; col < width; col++, k += 4) {
      // Measure from the center, then from the center of the nearest rounded corner.
      const x = col + 0.5 - width / 2
      const y = row + 0.5 - height / 2
      const cx = Math.abs(x) - width / 2 + r
      const cy = Math.abs(y) - height / 2 + r
      let nx = 0
      let ny = 0
      let depth: number
      if (cx > 0 && cy > 0) {
        const length = Math.hypot(cx, cy)
        depth = r - length
        nx = cx / length
        ny = cy / length
      } else if (cx > cy) {
        depth = r - cx
        nx = 1
      } else {
        depth = r - cy
        ny = 1
      }
      const t = Math.min(1, Math.max(0, 1 - depth / bezel))
      const bend = (1 - Math.sqrt(1 - t * t)) * 127
      pixels[k] = 128 - Math.sign(x) * nx * bend
      pixels[k + 1] = 128 - Math.sign(y) * ny * bend
      pixels[k + 2] = 128
      pixels[k + 3] = 255
    }
  }
  return pixels
}

/** The same map as an image an SVG filter can load. */
export function rimImage(width: number, height: number, radius: number, bezel: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.putImageData(new ImageData(rimPixels(width, height, radius, bezel), width, height), 0, 0)
  return canvas.toDataURL()
}

/** Only Chromium can bend what is behind an element. Other browsers get the plain frosted glass in style.css. */
export const canRefract = typeof navigator !== 'undefined' && /Chrome\//.test(navigator.userAgent)
