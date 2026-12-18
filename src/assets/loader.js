export const ASSET_DIR = 'assets/';

export const ASSETS = {
  // v3.1: props are resized WebP (aspect ratio kept, so layout is unchanged).
  // The headphones and remote props are disabled in the scene; their images were removed in 3.1 (restore from git history to re-enable).
  books: 'books.webp',
  chair: 'chair.webp',
  clockAsset: 'clock.webp',
  plant: 'plant.webp',
  cubeBase: 'cubeBase.webp',
  hifiRack: 'hifi-rack.webp',
  lamp: 'lamp.webp',
  mug: 'mug.webp',
  recordPlayer: 'record-player.webp',
  speaker: 'speaker.webp',
  guestbook: 'guestbook.webp',
  moon: 'moon.webp',
  cityNight: 'city-night.webp',
  roomBackplate: 'room-backplate.webp',
  table: 'table.webp',
  tv: 'tv.webp'
};

export const images = {};

export function loadAssets(ui) {
  const assetEntries = Object.entries(ASSETS);
  let loadedAssets = 0;

  assetEntries.forEach(([key, file]) => {
    const img = new Image();
    img.onload = () => {
      loadedAssets += 1;
      ui.loaderTxt.textContent = `LOADING ASSETS… ${loadedAssets}/${assetEntries.length}`;
      if (loadedAssets === assetEntries.length) {
        setTimeout(() => ui.init.classList.add('hide'), 500);
      }
    };
    img.onerror = () => {
      // A missing asset is skipped quietly: every draw call already checks
      // naturalWidth, so the room still renders without it.
      console.error(`[hush loader] failed to load: ${ASSET_DIR}${file}`);
      loadedAssets += 1;
      ui.loaderTxt.textContent = `LOADING ASSETS… ${loadedAssets}/${assetEntries.length}`;
      if (loadedAssets === assetEntries.length) {
        setTimeout(() => ui.init.classList.add('hide'), 500);
      }
    };
    img.decoding = 'async';
    img.src = ASSET_DIR + file;
    images[key] = img;
  });
}
