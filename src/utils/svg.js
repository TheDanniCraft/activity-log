import { PHONE_TEMPLATE, WIDE_TEMPLATE } from './cardTemplates.js';

const LIGHT = { background: '#ffffff', text: '#24292f', muted: '#59636e', border: '#d0d7de' };
const DARK = { background: '#0d1117', text: '#e6edf3', muted: '#9198a1', border: '#3d444d' };
// `accent` has no default, so the newest event only stands out when someone asks for it.
export const SVG_COLORS = [...Object.keys(LIGHT), 'accent'];

export function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
    })[character]);
}

export function plainText(value) {
    return value.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1');
}

const colorRules = colors => [
    colors.text && `text { fill: ${colors.text}; }`,
    colors.muted && `.repo { fill: ${colors.muted}; }`,
    colors.background && `.card { fill: ${colors.background}; }`,
    colors.border && `.card, .rule { stroke: ${colors.border}; }`,
    colors.accent && `.newest .event { fill: ${colors.accent}; }`
].filter(Boolean).join(' ');

// A color set at the top level counts for both modes, `dark` only for dark mode.
function stylesheet(style, css) {
    const pick = colors => Object.fromEntries(SVG_COLORS.filter(key => colors?.[key]).map(key => [key, colors[key]]));
    const own = pick(style);
    return `<style>
text { font: 16px system-ui, -apple-system, "Segoe UI", sans-serif; } .title { font-size: 22px; font-weight: 700; } .event { font-weight: 600; } .repo { font-size: 15px; }
.card, .rule { stroke-width: 2; } .tilt { transform: rotate(${style.rotate || 0}deg); transform-box: fill-box; transform-origin: center; }
${colorRules({ ...LIGHT, ...own })}
@media (prefers-color-scheme: dark) { ${colorRules({ ...DARK, ...own, ...pick(style.dark) })} }${css ? `\n${css.replace(/&/g, '&amp;')}` : ''}
</style>`;
}

// A template is a normal SVG for one entry. Its ROW part is repeated for every entry.
export function parseTemplate(source) {
    const open = source.match(/<svg\b[^>]*>/);
    const size = open?.[0].match(/\sviewBox="0 0 (\d+) (\d+)"/);
    if (!size) throw new Error('needs an <svg> with a viewBox such as "0 0 840 160" in whole numbers');
    const parts = source.match(/^([\s\S]*?)<!--ROW y=(\d+) height=(\d+)-->([\s\S]*?)<!--\/ROW-->([\s\S]*)$/);
    if (!parts) throw new Error('needs one row between <!--ROW y=82 height=46--> and <!--/ROW-->');
    const [, before, top, rowHeight, row, after] = parts;
    const template = { before, row, after, width: Number(size[1]), height: Number(size[2]), top: Number(top), rowHeight: Number(rowHeight) };
    if (!template.rowHeight || template.top + template.rowHeight > template.height) {
        throw new Error('has a row that is empty or lies outside of its viewBox');
    }
    return template;
}

function shorten(value, length) {
    const characters = Array.from(value);
    return length && characters.length > length ? `${characters.slice(0, length - 1).join('').trimEnd()}…` : value;
}

// Fills {name}, {name:20} for at most 20 characters and {height-20} for sums with the height.
function fill(source, values) {
    return source
        .replace(/\{height(?:([+-])(\d+))?\}/g, (_, sign, number) => values.height + (number ? Number(sign + number) : 0))
        .replace(/\{(\w+)(?::(\d+))?\}/g, (match, name, length) => !Object.hasOwn(values, name) ? match
            : name === 'styles' ? values.styles : escapeXml(shorten(String(values[name] ?? ''), Number(length))));
}

const rowValues = (row, index) => ({
    ...row.data, index: index + 1, event: row.event ?? '', repo: row.repo, date: row.date,
    description: plainText(row.description), url: row.url ?? ''
});

// Returns the whole card and the same card cut into a header, one strip per entry and a footer.
export function renderCard(rows, { svgStyle = {}, svgCss = '', svgTemplate } = {}, template = parseTemplate(svgTemplate || WIDE_TEMPLATE)) {
    const { width, top, rowHeight } = template;
    const height = template.height + (rows.length - 1) * rowHeight;
    const shared = { height, title: svgStyle.title || 'Recent activity', radius: svgStyle.radius ?? 12, styles: stylesheet(svgStyle, svgCss) };
    const drawing = [
        fill(template.before, shared),
        ...rows.map((row, index) => `<g class="row${index ? '' : ' newest'}" transform="translate(0 ${index * rowHeight})">${fill(template.row, { ...shared, ...rowValues(row, index) })}</g>\n`),
        fill(template.after, shared)
    ].join('');
    const crop = (from, to) => drawing.replace(/<svg\b[^>]*>/, tag => tag
        .replace(/\s(?:width|height|viewBox)="[^"]*"/g, '')
        .replace('<svg', `<svg width="${width}" height="${to - from}" viewBox="0 ${from} ${width} ${to - from}"`));
    const cuts = [0, ...rows.map((_, index) => top + index * rowHeight), top + rows.length * rowHeight, height];
    const names = ['top', ...rows.map((_, index) => String(index + 1)), 'bottom'];
    const strips = names.map((name, index) => ({ name, from: cuts[index], to: cuts[index + 1] }))
        .filter(({ from, to }) => to > from)
        .map(({ name, from, to }) => ({ name, content: crop(from, to) }));
    return { full: crop(0, height), strips };
}

// Every file of the clickable card. Without an own template there is also a version for phones.
export function renderCardFiles(rows, options = {}) {
    if (!rows.length) return [];
    const folder = options.cardPath || 'activity-log';
    const phone = options.svgTemplatePhone || (!options.svgTemplate && PHONE_TEMPLATE);
    return [
        ...renderCard(rows, options).strips.map(({ name, content }) => ({ name, path: `${folder}/${name}.svg`, content })),
        ...(phone ? renderCard(rows, options, parseTemplate(phone)).strips.map(({ name, content }) => ({ name, phone: true, path: `${folder}/${name}-phone.svg`, content })) : [])
    ];
}
