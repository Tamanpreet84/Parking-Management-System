const store = require("./_store");

module.exports = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");

  if (req.method !== "POST") {
    return res.status(405).json({ FAIL: "FAIL", MESSAGE: "Method not allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }

  const { vehicleNumber, vehicleType } = body || {};
  const result = store.parkVehicle(vehicleNumber, vehicleType);
  res.status(200).json(result);
};
