const { getCaptions } = require('../lib/services');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate');
  try {
    const data = await getCaptions(req.query.videoId);
    res.status(200).json(data);
  } catch (err) {
    console.error('Captions error:', err.message);
    res.status(err.status || 500).json({ kind: 'none', lines: [], error: err.message });
  }
};
