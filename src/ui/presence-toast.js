// v3.1: quiet notes about the building and the city, shown now and then.
// They describe the scene; they never claim a real person has joined.
const NOTES = [
  'a light comes on across the street',
  'a train passes somewhere far below',
  'someone upstairs puts a record on',
  'the lift hums somewhere in the building',
  'a delivery drone drifts past the window',
  'the neon across the road flickers back to life',
  'a siren fades out across the river',
  'the rain on the glass picks up for a moment',
  'a taxi waits in the street below',
  'the heating ticks quietly in the walls',
];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

export function createPresenceToast(getEnabled) {
  const el = document.getElementById('presenceToast');
  if (!el) return;

  let showTimer = null;
  let hideTimer = null;

  function scheduleNext() {
    clearTimeout(showTimer);
    showTimer = setTimeout(trigger, rand(90_000, 180_000));
  }

  function trigger() {
    if (!getEnabled()) {
      scheduleNext();
      return;
    }
    el.textContent = NOTES[Math.floor(Math.random() * NOTES.length)];
    el.classList.add('show');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      el.classList.remove('show');
      scheduleNext();
    }, 5000);
  }

  // First note 45–90 s after load
  showTimer = setTimeout(trigger, rand(45_000, 90_000));
}
