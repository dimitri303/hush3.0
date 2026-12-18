// v3.1: pre-blurred copy of a pass canvas.
//
// Bloom, atmosphere, light wrap and reflection used to apply a CSS blur() to a
// full-size canvas at composite time, i.e. every frame, even though their
// content only changes when the (throttled) pass re-renders. The blur is now
// applied once per pass render into this cache, optionally at reduced size
// (blur hides the lower resolution), and compositing is a plain drawImage.
export function createBlurCache(scale = 0.5) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');

  // blurPx is in the source canvas's pixel space, as the old composite used it.
  function update(src, blurPx) {
    const w = Math.max(1, Math.round(src.width * scale));
    const h = Math.max(1, Math.round(src.height * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.filter = blurPx > 0 ? `blur(${(blurPx * scale).toFixed(2)}px)` : 'none';
    ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, w, h);
    ctx.filter = 'none';
  }

  return { canvas, update };
}
