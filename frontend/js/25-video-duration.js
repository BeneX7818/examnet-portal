// Video length for Drive links (admin table only). The API key lives in Supabase, not in this repo.
const durationCache = new Map(); // link -> Promise of label
let driveKeyPromise = null;

function getDriveKey() {
  driveKeyPromise ||= supabaseClient.from('app_secrets').select('value').eq('name', 'drive_api_key').maybeSingle()
    .then(({ data }) => {
      if (!data) driveKeyPromise = null; // not set yet: look again next time
      return data?.value.trim() || '';
    });
  return driveKeyPromise;
}

function formatDuration(ms) {
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

async function fetchDuration(link, key) {
  const url = new URL(link);
  const id = url.pathname.match(/\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id');
  if (!id) return 'Not a video file link';
  const resourceKey = url.searchParams.get('resourcekey');
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=mimeType,videoMediaMetadata(durationMillis)&supportsAllDrives=true&key=${encodeURIComponent(key)}`,
    resourceKey ? { headers: { 'X-Goog-Drive-Resource-Keys': `${id}/${resourceKey}` } } : undefined);
  if (res.status === 404) return 'Not shared with "Anyone with the link"';
  if (!res.ok) { durationCache.delete(link); return `Duration error ${res.status}: check API key`; }
  const file = await res.json();
  const ms = file.videoMediaMetadata?.durationMillis;
  if (ms) return 'Duration: ' + formatDuration(Number(ms));
  if (!file.mimeType?.startsWith('video/')) return 'Not a video';
  durationCache.delete(link); // Drive may still be processing it
  return 'Duration not ready yet';
}

async function fillDurations() {
  const spots = [...document.querySelectorAll('.video-duration')];
  if (!spots.length || !supabaseClient) return;
  const key = await getDriveKey();
  if (!key) return;
  let next = 0;
  const worker = async () => { // a few at a time, to be gentle on the quota
    while (next < spots.length) {
      const spot = spots[next++], link = spot.dataset.link;
      if (!spot.isConnected) continue;
      if (!durationCache.has(link)) durationCache.set(link, fetchDuration(link, key).catch(() => {
        durationCache.delete(link);
        return 'Duration unavailable';
      }));
      spot.textContent = await durationCache.get(link);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}
