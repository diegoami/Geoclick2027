import type { MultiLineString } from 'geojson';

type Point = { x: number; y: number };

function segmentDistanceSquared(point: Point, start: Point, end: Point): number {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const lengthSquared = dx * dx + dy * dy;
	const fraction = lengthSquared
		? Math.min(
				1,
				Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared)
			)
		: 0;
	return (point.x - start.x - fraction * dx) ** 2 + (point.y - start.y - fraction * dy) ** 2;
}

export function riverAt(
	rivers: readonly { id: string; geometry: MultiLineString }[],
	point: Point,
	project: (position: [number, number]) => Point,
	promptedId: string,
	tolerance: number
): string | undefined {
	let closestId: string | undefined;
	let closestDistance = tolerance ** 2;
	for (const { id, geometry } of rivers) {
		for (const line of geometry.coordinates) {
			let previous: Point | undefined;
			for (const [longitude, latitude] of line) {
				const current = project([longitude, latitude]);
				if (previous) {
					const distance = segmentDistanceSquared(point, previous, current);
					if (
						distance < closestDistance ||
						(distance === closestDistance && (!closestId || id === promptedId))
					) {
						closestId = id;
						closestDistance = distance;
					}
				}
				previous = current;
			}
		}
	}
	return closestId;
}
