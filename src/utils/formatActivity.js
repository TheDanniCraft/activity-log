import path from 'path';
import { escapeXml, plainText, renderCard, renderCardFiles } from './svg.js';

function htmlText(value) {
    return escapeXml(value)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
}

function tableCell(value) {
    return value.replace(/\|/g, '&#124;').replace(/\r?\n/g, '<br>');
}

// The strips of the card without spaces in between, so that they look like one picture.
function linkedCard(rows, options) {
    const files = renderCardFiles(rows, options);
    const folder = path.posix.dirname(options.outputPath || 'README.md');
    const source = (file) => path.posix.relative(folder, file.path).split('/').map(encodeURIComponent).join('/');
    const strips = files.filter((file) => !file.phone).map((file) => {
        const phone = files.find((other) => other.phone && other.name === file.name);
        const row = rows[Number(file.name) - 1];
        const text = row ? plainText(row.description) : '';
        const alt = !row || text.includes(row.date) ? text : `${text}, ${row.date}`;
        const image = `<img src="${source(file)}" alt="${escapeXml(alt)}" align="top">`;
        const picture = phone ? `<picture><source media="(max-width: 767px)" srcset="${source(phone)}">${image}</picture>` : image;
        return row?.url ? `<a href="${escapeXml(row.url)}">${picture}</a>` : picture;
    });
    return `<p align="center">${strips.join('<br>')}</p>`;
}

export function formatActivity(rows, options = {}) {
    // Nothing to show: the caller keeps what is already there.
    if (!rows.length) return '';
    const { style = 'MARKDOWN', outputMode = 'list' } = options;
    if (outputMode === 'svg') return renderCard(rows, options).full;
    if (outputMode === 'card') return linkedCard(rows, options);
    if (outputMode === 'table') {
        const headers = ['Date', 'Event', 'Repository', 'Description'];
        const cells = rows.map(row => [row.date, row.type, row.repoUrl ? `[${row.repo}](${row.repoUrl})` : row.repo, row.description]);
        if (style === 'HTML') {
            return `<table>\n<thead><tr>${headers.map(label => `<th>${label}</th>`).join('')}</tr></thead>\n<tbody>\n${cells.map(row => `<tr>${row.map(cell => `<td>${htmlText(cell)}</td>`).join('')}</tr>`).join('\n')}\n</tbody>\n</table>`;
        }
        return [`| ${headers.join(' | ')} |`, '| --- | --- | --- | --- |', ...cells.map(row => `| ${row.map(tableCell).join(' | ')} |`)].join('\n');
    }
    const items = rows.map((row, index) => style === 'HTML'
        ? `<li>${htmlText(row.description)}</li>`
        : `${index + 1}. ${row.description}`);
    return style === 'HTML' ? `<ol>\n${items.join('\n')}\n</ol>` : items.join('\n');
}
