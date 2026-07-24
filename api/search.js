const store = require("./_store");

module.exports = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");

  const vehicleNumber = req.query.vehicleNumber || "";
  const result = store.searchVehicle(vehicleNumber);
  res.status(200).json(result);
};
