const express = require('express');
const path = require('path');
const { searchVideos, searchLyrics, getCaptions } = require('./lib/services');

const app = express();
const PORT = process.env.PORT || 3456;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/search', async (req, res) => {
  try {
    const results = await searchVideos(req.query.q);
    res.json({ results });
  } catch (err) {
    console.error('YouTube search error:', err.message);
    res.status(err.status || 500).json({
      error: err.status ? err.message : 'Không thể tìm kiếm trên YouTube lúc này. Thử lại sau nhé!'
    });
  }
});

app.get('/api/lyrics', async (req, res) => {
  try {
    const data = await searchLyrics(req.query.q, req.query.author);
    res.json(data);
  } catch (err) {
    console.error('Lyrics search error:', err.message);
    res.status(err.status || 500).json({
      error: err.status ? err.message : 'Không thể tải lời bài hát lúc này.'
    });
  }
});

app.get('/api/captions', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    res.json(await getCaptions(req.query.videoId));
  } catch (err) {
    console.error('Captions error:', err.message);
    res.status(err.status || 500).json({ kind: 'none', lines: [], error: err.message });
  }
});

app.use('/api', (_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`SingTube đang chạy tại http://localhost:${PORT}`);
  });
}

module.exports = app;
