const { searchLyrics } = require('../lib/services');

module.exports = async (req, res) => {
  try {
    const data = await searchLyrics(req.query.q, req.query.author);
    res.status(200).json(data);
  } catch (err) {
    console.error('Lyrics search error:', err.message);
    res.status(err.status || 500).json({
      error: err.status ? err.message : 'Không thể tải lời bài hát lúc này.'
    });
  }
};
