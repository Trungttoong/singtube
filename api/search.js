const { searchVideos } = require('../lib/services');

module.exports = async (req, res) => {
  try {
    const results = await searchVideos(req.query.q);
    res.status(200).json({ results });
  } catch (err) {
    console.error('YouTube search error:', err.message);
    res.status(err.status || 500).json({
      error: err.status ? err.message : 'Không thể tìm kiếm trên YouTube lúc này. Thử lại sau nhé!'
    });
  }
};
