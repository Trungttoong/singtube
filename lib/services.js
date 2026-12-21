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

function cleanTrackQuery(rawTitle) {
  if (!rawTitle) return '';
  return rawTitle
    .replace(/\[.*?\]/g, ' ')
    .replace(/\(.*?(official|mv|video|audio|lyric|karaoke|hd|4k|live|ver|version|prod|feat|ft\.|cover|remix).*?\)/gi, ' ')
    .replace(/\b(official\s*(music\s*)?video|official\s*mv|official\s*audio|lyrics?\s*video|karaoke|mv|hd|4k|m\/v)\b/gi, ' ')
    .replace(/[|•·🔥🎵🎶✨❤️💔⭐]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

async function queryLrclib(queryText) {
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(queryText)}`;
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

  const cleaned = cleanTrackQuery(qText);
  const candidatesToTry = [];

  if (cleaned) candidatesToTry.push(cleaned);
  if (qText !== cleaned) candidatesToTry.push(qText);

  const dashParts = cleaned.split(/\s*[-–—]\s*/).map((s) => s.trim()).filter(Boolean);
  if (dashParts.length >= 2) {
    candidatesToTry.push(`${dashParts[0]} ${dashParts[1]}`);
    candidatesToTry.push(dashParts[1]);
    candidatesToTry.push(dashParts[0]);
  } else if (author && !cleaned.toLowerCase().includes(author.toLowerCase())) {
    const cleanAuthor = author.replace(/\s*-\s*Topic$/i, '').replace(/Official/gi, '').trim();
    if (cleanAuthor) {
      candidatesToTry.push(`${cleaned} ${cleanAuthor}`);
    }
  }

  const uniqueQueries = [...new Set(candidatesToTry.filter((s) => s.length >= 2))];
  let tracks = [];
  let usedQuery = cleaned || qText;

  for (const q of uniqueQueries) {
    const found = await queryLrclib(q);
    if (found.length > 0) {
      tracks = found;
      usedQuery = q;
      break;
    }
  }

  const validTracks = tracks
    .filter((t) => t.syncedLyrics || t.plainLyrics)
    .sort((a, b) => (b.syncedLyrics ? 1 : 0) - (a.syncedLyrics ? 1 : 0))
    .slice(0, 10)
    .map((t) => ({
      id: t.id,
      trackName: t.trackName,
      artistName: t.artistName,
      albumName: t.albumName,
      duration: t.duration,
      syncedLyrics: t.syncedLyrics || '',
      plainLyrics: t.plainLyrics || ''
    }));

  return { query: usedQuery, tracks: validTracks };
}

module.exports = { searchVideos, searchLyrics };
