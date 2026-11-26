const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { extname, join, relative, resolve } = require("node:path");

const base = resolve(__dirname, "../docs");
const port = Number(process.env.ANALYTICS_LAB_PORT || 4176);
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".csv": "text/csv" };

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = join(base, pathname === "/" ? "index.html" : pathname);
    const kind = Object.hasOwn(types, extname(file)) ? types[extname(file)] : null;
    if (!kind || relative(base, file).startsWith("..")) {
      response.writeHead(404).end("File not found");
      return;
    }
    const data = await readFile(file);
    response.writeHead(200, { "Content-Type": kind + "; charset=utf-8", "Cache-Control": "no-store" });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    response.writeHead(404).end("File not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Analytics Incident Lab · http://127.0.0.1:${server.address().port}/`);
});
