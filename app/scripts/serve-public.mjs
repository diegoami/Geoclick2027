import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(
	process.env.GEOCLICK_PUBLIC_DIR ?? fileURLToPath(new URL('../build-public', import.meta.url))
);
const port = Number(process.env.GEOCLICK_PREVIEW_PORT ?? 3000);
const host = process.env.GEOCLICK_PREVIEW_HOST ?? '127.0.0.1';
const contentTypes = {
	'.css': 'text/css',
	'.html': 'text/html; charset=utf-8',
	'.json': 'application/json',
	'.js': 'text/javascript',
	'.mjs': 'text/javascript',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.txt': 'text/plain',
	'.xml': 'application/xml'
};

const server = createServer(async (req, res) => {
	if (req.method !== 'GET' && req.method !== 'HEAD') {
		res.writeHead(405, { Allow: 'GET, HEAD' }).end();
		return;
	}
	let url, pathname;
	try {
		url = new URL(req.url, 'http://local');
		pathname = decodeURIComponent(url.pathname);
	} catch {
		res.writeHead(400).end();
		return;
	}
	const candidate = resolve(root, '.' + pathname);
	if (candidate !== root && !candidate.startsWith(root + sep)) {
		res.writeHead(404).end();
		return;
	}
	const file =
		pathname === '/'
			? resolve(root, 'index.html')
			: extname(candidate)
				? candidate
				: candidate.replace(/[\\/]$/, '') + '.html';
	const info = await stat(file).catch(() => undefined);
	if (!info?.isFile()) {
		if (!extname(pathname)) {
			const notFound = await readFile(resolve(root, '404.html')).catch(() => undefined);
			if (notFound) {
				res
					.writeHead(404, { 'Content-Type': contentTypes['.html'] })
					.end(req.method === 'HEAD' ? undefined : notFound);
				return;
			}
		}
		res
			.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
			.end(req.method === 'HEAD' ? undefined : 'Page or asset not found');
		return;
	}

	if (/^\/Geoclick2027\/?$/.test(pathname)) {
		res.writeHead(308, { Location: '/' }).end();
		return;
	}

	// Static hosts follow the generated meta refresh. Expose the same destination
	// as an HTTP redirect when serving locally.
	if (/^\/(?:Geoclick2027(?:\/|$)|map\/)/.test(pathname) && extname(file) === '.html') {
		const html = await readFile(file, 'utf8');
		const location = /<meta http-equiv="refresh" content="0;url=(\/[^"]+)">/.exec(html)?.[1];
		if (location) {
			res.writeHead(308, { Location: location }).end();
			return;
		}
	}
	if (pathname !== '/' && pathname.endsWith('/')) {
		res.writeHead(308, { Location: url.pathname.replace(/\/+$/, '') + url.search }).end();
		return;
	}
	const headers = {
		'Accept-Ranges': 'bytes',
		'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
		'Content-Length': info.size
	};
	let range;
	if (req.headers.range) {
		const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
		const start = Number(match?.[1]);
		const end = Math.min(match?.[2] ? Number(match[2]) : info.size - 1, info.size - 1);
		if (!match || start >= info.size || start > end) {
			res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
			return;
		}
		range = { start, end };
		headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
		headers['Content-Length'] = end - start + 1;
	}

	res.writeHead(range ? 206 : 200, headers);
	if (req.method === 'HEAD') res.end();
	else
		createReadStream(file, range)
			.on('error', () => res.destroy())
			.pipe(res);
});

server.listen(port, host, () => console.log(`Geoclick public build at http://${host}:${port}`));
