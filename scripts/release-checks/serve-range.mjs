// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// A static server with byte-range support (HTTP 206), for the HTML5 ZIP check.
//   node serve-range.mjs <directory> <port> <log-file>
import { createReadStream, existsSync, statSync, createWriteStream } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const [root, portText, logFile] = process.argv.slice(2);
const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.pmtiles': 'application/octet-stream',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
	'.webp': 'image/webp',
	'.woff2': 'font/woff2',
	'.txt': 'text/plain; charset=utf-8'
};
const log = createWriteStream(logFile, { flags: 'w' });

createServer((request, response) => {
	const url = new URL(request.url, 'http://x');
	let file = path.join(root, decodeURIComponent(url.pathname));
	if (!file.startsWith(path.resolve(root))) {
		response.writeHead(403).end();
		return;
	}
	// A directory, or an unknown path, gets the app's own page (SPA fallback).
	if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
	if (!existsSync(file)) file = path.join(root, 'index.html');
	const { size } = statSync(file);
	const type = types[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
	const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? '');
	const write = (status, headers) => {
		log.write(`${status} ${request.method} ${url.pathname} ${headers['Content-Range'] ?? ''}\n`);
		response.writeHead(status, { 'Content-Type': type, 'Accept-Ranges': 'bytes', ...headers });
	};
	if (range) {
		const start = range[1] === '' ? Math.max(0, size - Number(range[2])) : Number(range[1]);
		const end =
			range[1] !== '' && range[2] !== '' ? Math.min(size - 1, Number(range[2])) : size - 1;
		if (start >= size || start > end) {
			write(416, { 'Content-Range': `bytes */${size}` });
			response.end();
			return;
		}
		write(206, {
			'Content-Range': `bytes ${start}-${end}/${size}`,
			'Content-Length': end - start + 1
		});
		createReadStream(file, { start, end }).pipe(response);
	} else {
		write(200, { 'Content-Length': size });
		createReadStream(file).pipe(response);
	}
}).listen(Number(portText), '127.0.0.1', () =>
	console.log(`serving ${root} on http://127.0.0.1:${portText}`)
);
