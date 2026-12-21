const yts = require('yt-search');

function extractVideoId(input) {
  if (!input) return null;
  const trimmed = input.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match) return match[1];
  }
  return null;
}

function normalizeForMatch(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMetadataSegment(seg) {
  const s = normalizeForMatch(seg);
  if (!s) return true;
  return /^(official(\s+(music\s+)?(video|mv|audio|lyric\s+video|visualizer))?|mv|m\s*v|lyrics?(\s+video)?|karaoke(\s+tone\s+(nam|nu))?|audio|hd|4k|full\s+hd|live(\s+version)?|prod\s+by.*|visualizer|teaser|trailer)$/.test(s);
}

function stripNoise(str) {
  return String(str || '')
    .replace(/\[.*?\]/g, ' ')
    .replace(/\(.*?(official|mv|m\/v|video|audio|lyric|karaoke|hd|4k|live|ver|version|prod|feat|ft\.|cover|remix|visualizer|ost|tone).*?\)/gi, ' ')
    .replace(/\b(official\s*(music\s*)?(video|mv|audio|visualizer)|lyrics?\s*video|karaoke(\s+tone\s+(nam|nữ|nu))?|m\/v|full\s*hd|4k|hd)\b/gi, ' ')
    .replace(/\s+(ft\.?|feat\.?|featuring)\s+[^-|()]+/gi, ' ')
    .replace(/[•·🔥🎵🎶✨❤️💔⭐]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseQueryParts(rawQuery, author = '') {
  const cleanAuthor = String(author || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\bOfficial\b/gi, '')
    .trim();

  // Split by pipe `|` first and drop metadata segments like "Official Music Video"
  const pipeParts = String(rawQuery || '')
    .split('|')
    .map((p) => stripNoise(p))
    .filter((p) => p && !isMetadataSegment(p));

  let parts = [];
  if (pipeParts.length >= 2) {
    parts = pipeParts.slice(0, 2);
  } else {
    const base = pipeParts[0] || stripNoise(rawQuery);
    const dashParts = base
      .split(/\s+[-–—]\s+/)
      .map((p) => stripNoise(p))
      .filter((p) => p && !isMetadataSegment(p));
    parts = dashParts.length >= 2 ? dashParts.slice(0, 2) : [base];
  }

  const normAuthor = normalizeForMatch(cleanAuthor);

  if (parts.length >= 2) {
    const [p1, p2] = parts;
    const n1 = normalizeForMatch(p1);
    const n2 = normalizeForMatch(p2);

    if (normAuthor && (n1.includes(normAuthor) || normAuthor.includes(n1))) {
      return { track: p2, artist: p1, altTrack: p1, altArtist: p2, cleanFull: `${p2} ${p1}` };
    }
    if (normAuthor && (n2.includes(normAuthor) || normAuthor.includes(n2))) {
      return { track: p1, artist: p2, altTrack: p2, altArtist: p1, cleanFull: `${p1} ${p2}` };
    }
    // Default YouTube convention: "Artist - Song"
    return { track: p2, artist: p1, altTrack: p1, altArtist: p2, cleanFull: `${p2} ${p1}` };
  }

  const single = parts[0] || stripNoise(rawQuery);
  return { track: single, artist: cleanAuthor, altTrack: '', altArtist: '', cleanFull: single };
}

function wordOverlapScore(a, b) {
  const wa = normalizeForMatch(a).split(' ').filter(Boolean);
  const wb = normalizeForMatch(b).split(' ').filter(Boolean);
  if (wa.length === 0 || wb.length === 0) return 0;
  const setB = new Set(wb);
  let hits = 0;
  for (const w of wa) {
    if (setB.has(w)) hits++;
  }
  return hits / Math.max(wa.length, wb.length);
}

function scoreTrack(item, parsed) {
  const itemTrack = normalizeForMatch(item.trackName);
  const itemArtist = normalizeForMatch(item.artistName);
  if (!itemTrack) return -1;

  const targetTracks = [parsed.track, parsed.altTrack].map(normalizeForMatch).filter(Boolean);
  const targetArtists = [parsed.artist, parsed.altArtist].map(normalizeForMatch).filter(Boolean);

  let bestTitleScore = 0;
  for (const t of targetTracks) {
    if (itemTrack === t) {
      bestTitleScore = Math.max(bestTitleScore, 100);
    } else if (itemTrack.includes(t) || t.includes(itemTrack)) {
      const ratio = Math.min(itemTrack.length, t.length) / Math.max(itemTrack.length, t.length);
      bestTitleScore = Math.max(bestTitleScore, 60 + ratio * 35);
    } else {
      const overlap = wordOverlapScore(itemTrack, t);
      bestTitleScore = Math.max(bestTitleScore, overlap * 80);
    }
  }

  // Also check full query if user typed "song artist" without a dash
  const normFull = normalizeForMatch(parsed.cleanFull);
  if (bestTitleScore < 50 && normFull) {
    if (normFull.includes(itemTrack) && itemTrack.length >= 3) {
      bestTitleScore = Math.max(bestTitleScore, 65);
    }
  }

  // Reject completely unrelated songs (e.g. "Ur Last" when searching for "Tìm em")
  if (bestTitleScore < 40) return -1;

  let artistScore = 0;
  for (const a of targetArtists) {
    if (!a) continue;
    if (itemArtist === a) {
      artistScore = Math.max(artistScore, 50);
    } else if (itemArtist.includes(a) || a.includes(itemArtist)) {
      artistScore = Math.max(artistScore, 35);
    } else {
      artistScore = Math.max(artistScore, wordOverlapScore(itemArtist, a) * 30);
    }
  }

  const syncedBonus = item.syncedLyrics ? 18 : 0;
  return bestTitleScore + artistScore + syncedBonus;
}

async function searchVideos(q) {
  const query = (q || '').trim();
  if (!query) {
    const err = new Error('Vui lòng nhập tên bài hát hoặc link YouTube.');
    err.status = 400;
    throw err;
  }

  const directId = extractVideoId(query);
  if (directId && (query.includes('youtu') || query.length === 11)) {
    try {
      const video = await yts({ videoId: directId });
      if (video) {
        return [
          {
            videoId: video.videoId,
            title: video.title,
            author: video.author?.name || 'YouTube',
            duration: video.timestamp || '',
            seconds: video.seconds || 0,
            views: video.views || 0,
            thumbnail: video.thumbnail || `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`,
            url: video.url
          }
        ];
      }
    } catch {
      // Fallback to normal search
    }
  }

  const r = await yts(query);
  return (r.videos || []).slice(0, 16).map((v) => ({
    videoId: v.videoId,
    title: v.title,
    author: v.author?.name || 'YouTube',
    duration: v.timestamp || '',
    seconds: v.seconds || 0,
    views: v.views || 0,
    thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
    url: v.url
  }));
}

async function queryLrclibUrl(url) {
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'SingTube/1.0.0 (Web Singing Practice App)'
    }
  });
  if (!resp.ok) return [];
  const data = await resp.json();
  return Array.isArray(data) ? data : [];
}

async function searchLyrics(rawQuery, author = '') {
  const qText = (rawQuery || '').trim();
  if (!qText) {
    const err = new Error('Thiếu từ khóa tìm lời bài hát.');
    err.status = 400;
    throw err;
  }

  const parsed = parseQueryParts(qText, author);
  const urlsToTry = [];

  if (parsed.track && parsed.artist) {
    urlsToTry.push(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(parsed.track)}&artist_name=${encodeURIComponent(parsed.artist)}`
    );
  }
  if (parsed.altTrack && parsed.altArtist) {
    urlsToTry.push(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(parsed.altTrack)}&artist_name=${encodeURIComponent(parsed.altArtist)}`
    );
  }
  if (parsed.track && parsed.artist) {
    urlsToTry.push(`https://lrclib.net/api/search?q=${encodeURIComponent(`${parsed.track} ${parsed.artist}`)}`);
  }
  if (parsed.track) {
    urlsToTry.push(`https://lrclib.net/api/search?track_name=${encodeURIComponent(parsed.track)}`);
    urlsToTry.push(`https://lrclib.net/api/search?q=${encodeURIComponent(parsed.track)}`);
  }
  if (parsed.cleanFull && parsed.cleanFull !== parsed.track) {
    urlsToTry.push(`https://lrclib.net/api/search?q=${encodeURIComponent(parsed.cleanFull)}`);
  }

  const uniqueUrls = [...new Set(urlsToTry)];
  const seenIds = new Set();
  const scored = [];

  for (const url of uniqueUrls) {
    const found = await queryLrclibUrl(url);
    for (const t of found) {
      if (!t || (!t.syncedLyrics && !t.plainLyrics) || seenIds.has(t.id)) continue;
      seenIds.add(t.id);
      const s = scoreTrack(t, parsed);
      if (s >= 0) {
        scored.push({ track: t, score: s });
      }
    }
    // Stop early once we have a high-confidence synced match
    if (scored.some((x) => x.score >= 130)) break;
  }

  scored.sort((a, b) => b.score - a.score);

  const validTracks = scored.slice(0, 10).map(({ track: t }) => ({
    id: t.id,
    trackName: t.trackName,
    artistName: t.artistName,
    albumName: t.albumName,
    duration: t.duration,
    syncedLyrics: t.syncedLyrics || '',
    plainLyrics: t.plainLyrics || ''
  }));

  return { query: parsed.cleanFull || qText, tracks: validTracks };
}

module.exports = { searchVideos, searchLyrics };
