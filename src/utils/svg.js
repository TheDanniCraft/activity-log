const LIGHT = { background: '#ffffff', text: '#24292f', muted: '#59636e', accent: '#2da44e', border: '#d0d7de' };
const DARK = { background: '#0d1117', text: '#e6edf3', muted: '#9198a1', accent: '#3fb950', border: '#3d444d' };
export const SVG_COLORS = Object.keys(LIGHT);

export function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
    })[character]);
}

export function plainText(value) {
    return value.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1');
}

// Emojis and East Asian characters take about twice the space of a Latin letter.
const characterWidth = character => /\p{Extended_Pictographic}|[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/u.test(character) ? 2 : 1;
const textWidth = value => Array.from(value).reduce((sum, character) => sum + characterWidth(character), 0);

export function wrapText(value, width = 80) {
    const lines = [];
    let line = '';
    for (let word of value.split(/\s+/u)) {
        if (line && textWidth(line) + textWidth(word) + 1 > width) {
            lines.push(line);
            line = '';
        }
        while (textWidth(word) > width) {
            let part = '';
            for (const character of word) {
                if (textWidth(part + character) > width) break;
                part += character;
            }
            lines.push(part);
            word = word.slice(part.length);
        }
        if (word) line += (line ? ' ' : '') + word;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

const colorRules = colors => [
    colors.text && `text { fill: ${colors.text}; }`,
    colors.muted && `.date { fill: ${colors.muted}; }`,
    colors.background && `.card { fill: ${colors.background}; }`,
    colors.border && `.card { stroke: ${colors.border}; } .line { fill: ${colors.border}; }`,
    colors.accent && `.newest .line { fill: ${colors.accent}; }`
].filter(Boolean).join(' ');

// A color set at the top level counts for both modes, `dark` only for dark mode.
function stylesheet(style, font, css) {
    const pick = colors => Object.fromEntries(SVG_COLORS.filter(key => colors?.[key]).map(key => [key, colors[key]]));
    const own = pick(style);
    return `<style>text { font: ${font}; } .card { stroke-width: 2; } ${colorRules({ ...LIGHT, ...own })} @media (prefers-color-scheme: dark) { ${colorRules({ ...DARK, ...own, ...pick(style.dark) })} }${css ? `\n${css.replace(/&/g, '&amp;')}` : ''}</style>`;
}

// Draws the content on an optional card and leaves enough room for its tilt and some space around it.
function draw({ width, height, margin = 0, title, content, card, tilt, className, styles }) {
    const angle = Math.abs(tilt) * Math.PI / 180;
    const outerWidth = Math.ceil(width * Math.cos(angle) + height * Math.sin(angle)) + 2 * margin;
    const outerHeight = Math.ceil(height * Math.cos(angle) + width * Math.sin(angle)) + 2 * margin;
    const transform = tilt || margin
        ? ` transform="rotate(${tilt} ${outerWidth / 2} ${outerHeight / 2}) translate(${(outerWidth - width) / 2} ${(outerHeight - height) / 2})"`
        : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${outerWidth}" height="${outerHeight}" viewBox="0 0 ${outerWidth} ${outerHeight}" role="img" aria-labelledby="title">
<title id="title">${escapeXml(title)}</title>
${styles}
<g class="${className}"${transform}>
${card}${content}
</g>
</svg>\n`;
}

const cardShape = (width, height, radius) => `<rect class="card" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius}"/>\n`;

// All entries in one picture.
export function renderList(rows, style = {}, css = '') {
    const width = style.width || 900;
    const textX = 20 + (String(rows.length).length + 2) * 10;
    let y = 52;
    const body = rows.map((row, index) => {
        const rowY = y;
        const lines = wrapText(plainText(row.description), Math.floor((width - textX - 20) / 10)).map(line => {
            const element = `<text class="description" x="${textX}" y="${y}" dominant-baseline="hanging">${escapeXml(line)}</text>`;
            y += 22;
            return element;
        }).join('\n');
        y += 12;
        return `<g class="activity-row"><text class="ordinal" x="${textX - 12}" y="${rowY}" text-anchor="end" dominant-baseline="hanging">${index + 1}.</text>\n${lines}</g>`;
    }).join('\n');
    const height = y + 12;
    return draw({
        width, height, title: 'Recent Activity', className: 'list', tilt: style.rotate || 0,
        styles: stylesheet(style, '16px ui-monospace, monospace', css),
        // Without a background or border the picture stays transparent.
        card: style.background || style.border ? cardShape(width, height, style.radius ?? 6) : '',
        content: `<text class="heading" x="20" y="16" dominant-baseline="hanging" font-weight="bold">Recent Activity</text>\n${body}`
    });
}

// One picture per entry, so that every entry can have its own link.
export function renderCards(rows, style = {}, css = '') {
    const width = style.width || 400;
    const maxLines = 3;
    const wrapped = rows.map(row => {
        const lines = wrapText(plainText(row.description), Math.floor((width - 56) / 8.6));
        return lines.length > maxLines ? [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1].slice(0, -1)}…`] : lines;
    });
    // The default template has no date, but a custom one may already show it.
    const showDate = !rows.some(row => row.date && row.description.includes(row.date));
    const height = (showDate ? 62 : 38) + Math.max(0, ...wrapped.map(lines => lines.length)) * 21;
    return rows.map((row, index) => draw({
        width, height, margin: 5, title: `${plainText(row.description)}, ${row.date}`, className: index ? 'entry' : 'entry newest',
        tilt: (index % 2 ? -1 : 1) * (style.rotate || 0) || 0,
        styles: stylesheet(style, '600 15px system-ui, -apple-system, "Segoe UI", sans-serif', `.date { font-size: 13px; font-weight: 400; }${css ? `\n${css}` : ''}`),
        card: cardShape(width, height, style.radius ?? 10),
        content: [
            `<rect class="line" x="18" y="20" width="5" height="${height - 40}" rx="2.5"/>`,
            ...wrapped[index].map((line, number) => `<text class="description" x="38" y="${34 + number * 21}">${escapeXml(line)}</text>`),
            ...(showDate ? [`<text class="date" x="38" y="${height - 21}">${escapeXml(row.date)}</text>`] : [])
        ].join('\n')
    }));
}
