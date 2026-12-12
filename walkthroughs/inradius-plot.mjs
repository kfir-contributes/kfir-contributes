// Each panel keeps one scale for both axes so a circle stays a circle.
function panel({shape, point, before, after}, cx, cy, width, height) {
    const outer = shape.rings[0];
    const xs = outer.map(([x]) => x);
    const ys = outer.map(([, y]) => y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const scale = Math.min(width / (x1 - x0), height / (y1 - y0));
    const X = x => +(cx + (x - (x0 + x1) / 2) * scale).toFixed(3);
    const Y = y => +(cy - (y - (y0 + y1) / 2) * scale).toFixed(3);
    const paths = shape.rings.map(ring =>
        'M' + ring.map(([x, y]) => [X(x), Y(y)].join(',')).join('L') + 'Z'
    ).join('');
    const box = `M${X(x0)},${Y(y0)}H${X(x1)}V${Y(y1)}H${X(x0)}Z`;
    const color = before === after ? '#405369' : '#087558';
    const title = shape.name[0].toUpperCase() + shape.name.slice(1);
    const number = n => n.toLocaleString('en-US');
    return `  <g>
    <text x="${cx}" y="${cy - height / 2 - 17}" font-size="19" font-weight="bold">${title}</text>
    <path d="${box}" stroke="#8092a7" stroke-width="1.5" stroke-dasharray="5 4" fill="none"/>
    <path d="${paths}" stroke="#365679" stroke-width="2" fill="#dfeaf5" fill-rule="evenodd"/>
    <circle cx="${X(point[0])}" cy="${Y(point[1])}" r="${+(point.distance * scale).toFixed(3)}" fill="#92e2c9" stroke="#087558" stroke-width="2"/>
    <circle cx="${X(point[0])}" cy="${Y(point[1])}" r="3" fill="#065d46"/>
    <text x="${cx}" y="${cy + height / 2 + 29}" font-size="18" fill="${color}" font-weight="bold">${number(before)} → ${number(after)} probes</text>
  </g>`;
}

export function plotCircles([rectangle, triangle, frame, tilted]) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="808" height="432" viewBox="0 0 808 432" font-family="Arial, sans-serif" fill="#18283c" text-anchor="middle">
  <title>Polylabel search probes at precision 0.001</title>
  <desc>The circle reaches half the shorter bounding-box side only in the first case. The other three still need the ordinary search.</desc>
  <rect width="808" height="432" rx="14" fill="#f8fafc"/>
  <path d="M24 150H784M269 177V410M539 177V410" stroke="#d3dce6"/>
${panel(rectangle, 404, 72, 672, 42)}
${panel(triangle, 135, 290, 204, 160)}
${panel(frame, 404, 290, 204, 160)}
${panel(tilted, 673, 290, 204, 160)}
</svg>\n`;
}
