const store = require("./_store");

module.exports = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  const data = store.getStatus();
  res.status(200).json(data);
};
