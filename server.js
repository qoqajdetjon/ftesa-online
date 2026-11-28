const http = require("http");
const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data", "rsvp.json");
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!ADMIN_PASSWORD) {
  console.error("Mungon ADMIN_PASSWORD. Nisni serverin me: ADMIN_PASSWORD=fjalekalimi npm start");
  process.exit(1);
}

// Vetëm këto skedarë shërbehen, që të mos ekspozohen server.js ose data/
const PUBLIC_FILES = {
  "/": "index.html",
  "/index.html": "index.html",
  "/styles.css": "styles.css",
  "/script.js": "script.js",
};
const ADMIN_FILES = {
  "/admin.html": "admin.html",
  "/admin.js": "admin.js",
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const MAX_BODY_BYTES = 10_000;
const MAX_GUESTS = 500;

// Shkrimet në skedar bëhen njëra pas tjetrës, që të mos humbasin konfirmime paralele
let writeQueue = Promise.resolve();

async function readRsvps() {
  let list;
  try {
    list = JSON.parse(await fsp.readFile(DATA_FILE, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  // Rezervimet e vjetra nuk kanë id: e llogarisim nga data dhe emri, që të mund të fshihen
  return list.map((r) =>
    r.id ? r : { ...r, id: crypto.createHash("sha256").update(`${r.createdAt}|${r.name}`).digest("hex") }
  );
}

class CapacityError extends Error {}

function addRsvp(entry) {
  const job = writeQueue.then(async () => {
    const list = await readRsvps();
    const booked = list.reduce((sum, r) => sum + r.guests, 0);
    if (booked + entry.guests > MAX_GUESTS) {
      throw new CapacityError("Kapaciteti është plotësuar. Na falni, nuk mund të regjistroheni më.");
    }
    list.push(entry);
    await fsp.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fsp.writeFile(DATA_FILE, JSON.stringify(list, null, 2));
  });
  writeQueue = job.catch(() => {});
  return job;
}

function deleteRsvp(id) {
  const job = writeQueue.then(async () => {
    const list = await readRsvps();
    const remaining = list.filter((r) => r.id !== id);
    if (remaining.length === list.length) return false;
    await fsp.writeFile(DATA_FILE, JSON.stringify(remaining, null, 2));
    return true;
  });
  writeQueue = job.catch(() => {});
  return job;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Kërkesa është shumë e madhe."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function validateRsvp(input) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const guests = Number(input.guests);
  const note = typeof input.note === "string" ? input.note.trim() : "";

  if (name.length < 2 || name.length > 100) {
    return { error: "Emri duhet të ketë 2–100 karaktere." };
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > 10) {
    return { error: "Numri i personave duhet të jetë midis 1 dhe 10." };
  }
  if (note.length > 500) {
    return { error: "Shënimi është shumë i gjatë (maksimumi 500 karaktere)." };
  }
  return { value: { id: crypto.randomUUID(), name, guests, note, createdAt: new Date().toISOString() } };
}

function isAuthorized(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return false;

  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const separator = decoded.indexOf(":");
  const password = separator >= 0 ? decoded.slice(separator + 1) : "";

  // Hash-et kanë gjatësi të njëjtë, që timingSafeEqual të funksionojë
  const given = crypto.createHash("sha256").update(password).digest();
  const expected = crypto.createHash("sha256").update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(given, expected);
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function requireAuth(res) {
  res.writeHead(401, {
    "WWW-Authenticate": 'Basic realm="Admin", charset="UTF-8"',
    "Content-Type": "text/plain; charset=utf-8",
  });
  res.end("Kërkohet fjalëkalimi i administratorit.");
}

async function sendFile(res, fileName, extraHeaders = {}) {
  const content = await fsp.readFile(path.join(ROOT, fileName));
  res.writeHead(200, {
    "Content-Type": MIME[path.extname(fileName)] || "application/octet-stream",
    ...extraHeaders,
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://localhost");

    if (req.method === "POST" && pathname === "/api/rsvp") {
      const raw = await readBody(req);
      let input;
      try {
        input = JSON.parse(raw);
      } catch {
        return sendJson(res, 400, { error: "Të dhënat nuk janë në formatin e duhur." });
      }
      const { value, error } = validateRsvp(input);
      if (error) return sendJson(res, 400, { error });

      try {
        await addRsvp(value);
      } catch (err) {
        if (err instanceof CapacityError) return sendJson(res, 409, { error: err.message });
        throw err;
      }
      return sendJson(res, 201, { ok: true });
    }

    if (req.method === "GET" && pathname === "/api/rsvp") {
      if (!isAuthorized(req)) return requireAuth(res);
      return sendJson(res, 200, await readRsvps());
    }

    if (req.method === "DELETE" && pathname.startsWith("/api/rsvp/")) {
      if (!isAuthorized(req)) return requireAuth(res);
      const id = decodeURIComponent(pathname.slice("/api/rsvp/".length));
      const deleted = await deleteRsvp(id);
      if (!deleted) return sendJson(res, 404, { error: "Rezervimi nuk u gjet." });
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "GET" && ADMIN_FILES[pathname]) {
      if (!isAuthorized(req)) return requireAuth(res);
      return sendFile(res, ADMIN_FILES[pathname], { "Cache-Control": "no-store" });
    }

    if (req.method === "GET" && PUBLIC_FILES[pathname]) {
      return sendFile(res, PUBLIC_FILES[pathname]);
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Nuk u gjet.");
  } catch (err) {
    if (err.status === 413) return sendJson(res, 413, { error: err.message });
    console.error(err);
    sendJson(res, 500, { error: "Gabim në server." });
  }
});

server.listen(PORT, () => {
  console.log(`Ftesa: http://localhost:${PORT}`);
  console.log(`Admin:  http://localhost:${PORT}/admin.html`);
});
