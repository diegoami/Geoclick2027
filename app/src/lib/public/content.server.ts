import asiaCapitals from '../../../../data/maps/asia-capitals/map.json';
import kazakhstan from '../../../../data/facts/kazakhstan.json';
import japan from '../../../../data/facts/japan.json';
import korea from '../../../../data/facts/south-korea.json';

export function asiaOverview() {
	const targets = asiaCapitals.targets.map(({ id, name, country }) => {
		if (!country) throw new Error('Missing Asia Capitals country: ' + id);
		return { id, name, country };
	});
	return {
		targets: targets.sort((a, b) => a.name.localeCompare(b.name, 'en')),
		facts: [
			{ id: 'astana', text: kazakhstan.astana.city.en[1] },
			{ id: 'tokyo', text: japan.tokyo.en[0] },
			{ id: 'seoul', text: korea.seoul.en[0] }
		].map(({ id, text }) => {
			const target = targets.find((entry) => entry.id === id);
			if (!target || !text) throw new Error('Missing Asia Capitals fact: ' + id);
			return { name: target.name, text };
		})
	};
}

export function publicOrigin(): string {
	const url = new URL(process.env.GEOCLICK_PUBLIC_ORIGIN ?? 'https://geoclick.net');
	if (
		url.protocol !== 'https:' ||
		url.username ||
		url.password ||
		url.pathname !== '/' ||
		url.search ||
		url.hash ||
		!url.hostname.includes('.') ||
		/(^|\.)(example\.(com|net|org)|example|invalid|localhost|test)$/.test(url.hostname)
	) {
		throw new Error('GEOCLICK_PUBLIC_ORIGIN needs an HTTPS origin with a production hostname');
	}
	return url.origin;
}
