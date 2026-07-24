const fs = require("fs");
const path = require("path");
const os = require("os");

const TOTAL_SLOTS = 10;

function getDataFilePath() {
  // Try writing to root data file if possible, otherwise fallback to OS tmp directory for Vercel Serverless
  const tmpPath = path.join(os.tmpdir(), "parking_data.txt");
  const localPath = path.join(__dirname, "..", "parking_data.txt");

  if (process.env.VERCEL) {
    return tmpPath;
  }

  try {
    if (fs.existsSync(localPath)) {
      fs.accessSync(localPath, fs.constants.W_OK);
      return localPath;
    }
  } catch (e) {
    // If local file isn't writable, use tmp
  }
  return tmpPath;
}

class Slot {
  constructor(slotNumber) {
    this.slotNumber = slotNumber;
    this.isOccupied = false;
    this.vehicleNumber = "-";
    this.vehicleType = "-";
    this.entryTime = 0;
  }
}

class ParkingLotStore {
  constructor() {
    this.slots = [];
    this.initSlots();
  }

  initSlots() {
    this.slots = [];
    for (let i = 1; i <= TOTAL_SLOTS; i++) {
      this.slots.push(new Slot(i));
    }
  }

  loadData() {
    this.initSlots();
    const filePath = getDataFilePath();
    if (!fs.existsSync(filePath)) {
      return;
    }

    try {
      const content = fs.readFileSync(filePath, "utf-8");
      const lines = content.trim().split("\n");

      lines.forEach((line) => {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 5) {
          const slotNum = parseInt(parts[0], 10);
          const occupiedFlag = parseInt(parts[1], 10);
          const vehicleNumber = parts[2];
          const vehicleType = parts[3];
          const entryTime = parseInt(parts[4], 10);

          const index = slotNum - 1;
          if (index >= 0 && index < TOTAL_SLOTS) {
            this.slots[index].slotNumber = slotNum;
            this.slots[index].isOccupied = occupiedFlag === 1;
            this.slots[index].vehicleNumber = vehicleNumber;
            this.slots[index].vehicleType = vehicleType;
            this.slots[index].entryTime = entryTime;
          }
        }
      });
    } catch (err) {
      console.error("Error reading data file:", err);
    }
  }

  saveData() {
    const filePath = getDataFilePath();
    try {
      const lines = this.slots.map((s) => {
        return `${s.slotNumber} ${s.isOccupied ? 1 : 0} ${s.vehicleNumber || "-"} ${s.vehicleType || "-"} ${s.entryTime || 0}`;
      });
      fs.writeFileSync(filePath, lines.join("\n"), "utf-8");
    } catch (err) {
      console.error("Error writing data file:", err);
    }
  }

  findEmptySlot() {
    return this.slots.findIndex((s) => !s.isOccupied);
  }

  findVehicle(vehicleNumber) {
    if (!vehicleNumber) return -1;
    const cleanNum = vehicleNumber.trim().toUpperCase();
    return this.slots.findIndex(
      (s) => s.isOccupied && s.vehicleNumber.toUpperCase() === cleanNum
    );
  }

  getStatus() {
    this.loadData();
    const occupiedCount = this.slots.filter((s) => s.isOccupied).length;
    const availableCount = TOTAL_SLOTS - occupiedCount;
    return {
      TOTAL: String(TOTAL_SLOTS),
      AVAILABLE: String(availableCount),
      OCCUPIED: String(occupiedCount),
    };
  }

  getList() {
    this.loadData();
    const vehicles = this.slots
      .filter((s) => s.isOccupied)
      .map((s) => ({
        SLOT: String(s.slotNumber),
        VEHICLE: s.vehicleNumber,
        TYPE: s.vehicleType,
        ENTRY: String(s.entryTime),
      }));
    return { vehicles };
  }

  searchVehicle(vehicleNumber) {
    this.loadData();
    const index = this.findVehicle(vehicleNumber);
    if (index === -1) {
      return { FAIL: "FAIL", MESSAGE: "Vehicle not found" };
    }
    const slot = this.slots[index];
    return {
      SUCCESS: "SUCCESS",
      SLOT: String(slot.slotNumber),
      VEHICLE: slot.vehicleNumber,
      TYPE: slot.vehicleType,
      ENTRY: String(slot.entryTime),
    };
  }

  parkVehicle(vehicleNumber, vehicleType) {
    this.loadData();
    if (!vehicleNumber || !vehicleType) {
      return { FAIL: "FAIL", MESSAGE: "Vehicle number and type required" };
    }

    if (this.findVehicle(vehicleNumber) !== -1) {
      return { FAIL: "FAIL", MESSAGE: "Vehicle already parked" };
    }

    const index = this.findEmptySlot();
    if (index === -1) {
      return { FAIL: "FAIL", MESSAGE: "Parking Full" };
    }

    const entryTime = Math.floor(Date.now() / 1000);
    this.slots[index].isOccupied = true;
    this.slots[index].vehicleNumber = vehicleNumber.trim();
    this.slots[index].vehicleType = vehicleType.trim();
    this.slots[index].entryTime = entryTime;

    this.saveData();

    return {
      SUCCESS: "SUCCESS",
      SLOT: String(this.slots[index].slotNumber),
      VEHICLE: this.slots[index].vehicleNumber,
      TYPE: this.slots[index].vehicleType,
      ENTRY: String(entryTime),
    };
  }

  calculateFee(vehicleType, durationMinutes) {
    let ratePerHour = 15;
    if (vehicleType === "Bike") ratePerHour = 10;
    else if (vehicleType === "Car") ratePerHour = 20;
    else if (vehicleType === "Truck") ratePerHour = 40;

    let hours = Math.floor(durationMinutes / 60);
    if (durationMinutes % 60 !== 0) {
      hours += 1;
    }
    if (hours === 0) {
      hours = 1;
    }

    return hours * ratePerHour;
  }

  exitVehicle(vehicleNumber) {
    this.loadData();
    const index = this.findVehicle(vehicleNumber);
    if (index === -1) {
      return { FAIL: "FAIL", MESSAGE: "Vehicle not found" };
    }

    const slot = this.slots[index];
    const currentTime = Math.floor(Date.now() / 1000);
    const durationSeconds = currentTime - slot.entryTime;
    const durationMinutes = Math.floor(durationSeconds / 60);
    const fee = this.calculateFee(slot.vehicleType, durationMinutes);

    const slotNumber = slot.slotNumber;
    const vehicleType = slot.vehicleType;
    const savedVehicleNum = slot.vehicleNumber;

    // Reset slot
    slot.isOccupied = false;
    slot.vehicleNumber = "-";
    slot.vehicleType = "-";
    slot.entryTime = 0;

    this.saveData();

    return {
      SUCCESS: "SUCCESS",
      SLOT: String(slotNumber),
      VEHICLE: savedVehicleNum,
      TYPE: vehicleType,
      DURATION: String(durationMinutes),
      FEE: String(fee),
    };
  }
}

const store = new ParkingLotStore();
module.exports = store;
