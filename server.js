const express = require('express');
const path = require('path');
const yts = require('yt-search');

const app = express();
const PORT = process.env.PORT || 3456;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Extract YouTube video ID if the user pastes a URL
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

// Clean YouTube video title to improve lyrics search accuracy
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

// Search YouTube videos
app.get('/api/search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.status(400).json({ error: 'Vui lòng nhập tên bài hát hoặc link YouTube.' });
    }

    const directId = extractVideoId(q);
    if (directId && (q.includes('youtu') || q.length === 11)) {
      try {
        const video = await yts({ videoId: directId });
        if (video) {
          return res.json({
            results: [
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
            ]
          });
        }
      } catch {
        // Fallback to normal search
      }
    }

    const r = await yts(q);
    const videos = (r.videos || []).slice(0, 16).map((v) => ({
      videoId: v.videoId,
      title: v.title,
      author: v.author?.name || 'YouTube',
      duration: v.timestamp || '',
      seconds: v.seconds || 0,
      views: v.views || 0,
      thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      url: v.url
    }));

    res.json({ results: videos });
  } catch (err) {
    console.error('YouTube search error:', err.message);
    res.status(500).json({ error: 'Không thể tìm kiếm trên YouTube lúc này. Thử lại sau nhé!' });
  }
});

async function queryLrclib(queryText) {
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(queryText)}`;
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'SingTube/1.0.0 (Local Singing Practice App)'
    }
  });
  if (!resp.ok) return [];
  const data = await resp.json();
  return Array.isArray(data) ? data : [];
}

// Search lyrics via LRCLIB (free, no API key, supports synced LRC + plain lyrics)
app.get('/api/lyrics', async (req, res) => {
  try {
    const rawQuery = (req.query.q || '').trim();
    const author = (req.query.author || '').trim();
    if (!rawQuery) {
      return res.status(400).json({ error: 'Thiếu từ khóa tìm lời bài hát.' });
    }

    const cleaned = cleanTrackQuery(rawQuery);
    const candidatesToTry = [];

    if (cleaned) candidatesToTry.push(cleaned);
    if (rawQuery !== cleaned) candidatesToTry.push(rawQuery);

    // If title has "Artist - Song", also try just the song part or swapped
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
    let usedQuery = cleaned || rawQuery;

    for (const q of uniqueQueries) {
      const found = await queryLrclib(q);
      if (found.length > 0) {
        tracks = found;
        usedQuery = q;
        break;
      }
    }

    // Filter out entries with neither synced nor plain lyrics, prioritize synced lyrics
    const validTracks = tracks
      .filter((t) => t.syncedLyrics || t.plainLyrics)
      .sort((a, b) => {
        const aSynced = a.syncedLyrics ? 1 : 0;
        const bSynced = b.syncedLyrics ? 1 : 0;
        return bSynced - aSynced;
      })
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

    res.json({
      query: usedQuery,
      tracks: validTracks
    });
  } catch (err) {
    console.error('Lyrics search error:', err.message);
    res.status(500).json({ error: 'Không thể tải lời bài hát lúc này.' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`SingTube đang chạy tại http://localhost:${PORT}`);
});
