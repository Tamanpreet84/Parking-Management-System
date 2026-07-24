/*
  local-server.js
  ---------------------------------------------------
  Local development server for ParkWise Parking Management System.
  Serves frontend static files and routes API requests to either:
  1. Compiled C++ backend binary (if available and executable), or
  2. Pure JavaScript parking store fallback.
*/

const http = require("http");
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");
const url = require("url");
const store = require("./api/_store");

const PORT = process.env.PORT || 3000;

// Path to the compiled C++ program (differs on Windows vs Mac/Linux)
const isWindows = process.platform === "win32";
const binaryName = isWindows ? "parking.exe" : "parking";

let PARKING_EXE = path.join(__dirname, binaryName);
if (!fs.existsSync(PARKING_EXE)) {
  PARKING_EXE = path.join(__dirname, "backend", binaryName);
}

// Folder that contains frontend files
let FRONTEND_DIR = __dirname;
if (fs.existsSync(path.join(__dirname, "public", "index.html"))) {
  FRONTEND_DIR = path.join(__dirname, "public");
} else if (fs.existsSync(path.join(__dirname, "frontend", "index.html"))) {
  FRONTEND_DIR = path.join(__dirname, "frontend");
}

function runParkingProgram(args) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PARKING_EXE)) {
      return reject(new Error("Binary not found"));
    }
    const exeDir = path.dirname(PARKING_EXE);
    execFile(PARKING_EXE, args, { cwd: exeDir }, (error, stdout, stderr) => {
      if (error) {
        reject(stderr || error.message);
        return;
      }
      resolve(stdout.trim());
    });
  });
}

function parseSimpleFormat(line) {
  const result = {};
  const parts = line.split(";");
  parts.forEach((part) => {
    const [key, value] = part.split("=");
    if (key) result[key.trim()] = value === undefined ? "" : value.trim();
  });
  return result;
}

function parseListFormat(line) {
  if (!line) return [];
  const entries = line.split("|").filter((e) => e.length > 0);
  return entries.map((entry) => {
    const obj = {};
    entry.split(",").forEach((pair) => {
      const [key, value] = pair.split("=");
      if (key) obj[key.trim()] = value === undefined ? "" : value.trim();
    });
    return obj;
  });
}

function sendJSON(res, statusCode, dataObj) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(dataObj));
}

function serveStaticFile(req, res) {
  let reqPath = req.url === "/" ? "/index.html" : req.url;
  const filePath = path.join(FRONTEND_DIR, reqPath);

  const ext = path.extname(filePath);
  const contentTypes = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon",
  };

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("File not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentTypes[ext] || "text/plain" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  try {
    // GET /api/status
    if (pathname === "/api/status" && req.method === "GET") {
      try {
        const output = await runParkingProgram(["status"]);
        return sendJSON(res, 200, parseSimpleFormat(output));
      } catch (e) {
        return sendJSON(res, 200, store.getStatus());
      }
    }

    // GET /api/list
    if (pathname === "/api/list" && req.method === "GET") {
      try {
        const output = await runParkingProgram(["list"]);
        return sendJSON(res, 200, { vehicles: parseListFormat(output) });
      } catch (e) {
        return sendJSON(res, 200, store.getList());
      }
    }

    // GET /api/search?vehicleNumber=XYZ
    if (pathname === "/api/search" && req.method === "GET") {
      const vehicleNumber = parsedUrl.query.vehicleNumber || "";
      try {
        const output = await runParkingProgram(["search", vehicleNumber]);
        return sendJSON(res, 200, parseSimpleFormat(output));
      } catch (e) {
        return sendJSON(res, 200, store.searchVehicle(vehicleNumber));
      }
    }

    // POST /api/park
    if (pathname === "/api/park" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", async () => {
        const data = JSON.parse(body || "{}");
        try {
          const output = await runParkingProgram(["park", data.vehicleNumber, data.vehicleType]);
          return sendJSON(res, 200, parseSimpleFormat(output));
        } catch (e) {
          return sendJSON(res, 200, store.parkVehicle(data.vehicleNumber, data.vehicleType));
        }
      });
      return;
    }

    // POST /api/exit
    if (pathname === "/api/exit" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", async () => {
        const data = JSON.parse(body || "{}");
        try {
          const output = await runParkingProgram(["exit", data.vehicleNumber]);
          return sendJSON(res, 200, parseSimpleFormat(output));
        } catch (e) {
          return sendJSON(res, 200, store.exitVehicle(data.vehicleNumber));
        }
      });
      return;
    }

    // Static files
    serveStaticFile(req, res);
  } catch (err) {
    sendJSON(res, 500, { FAIL: "SERVER_ERROR", MESSAGE: String(err) });
  }
});

server.listen(PORT, () => {
  console.log("=================================================");
  console.log(" ParkWise Server is running!");
  console.log(" Open in browser: http://localhost:" + PORT);
  console.log("=================================================");
});
