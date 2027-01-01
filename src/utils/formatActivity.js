import path from 'path';
import { escapeXml, plainText, renderList } from './svg.js';

function htmlText(value) {
    return escapeXml(value)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
}

function tableCell(value) {
    return value.replace(/\|/g, '&#124;').replace(/\r?\n/g, '<br>');
}

// Linked pictures without spaces in between, so GitHub places them side by side.
function cardList(rows, outputPath, cardsPath) {
    if (!rows.length) return '';
    const folder = path.posix.relative(path.posix.dirname(outputPath), cardsPath);
    const cards = rows.map((row, index) => {
        const src = `${folder}/${index + 1}.svg`.split('/').map(encodeURIComponent).join('/');
        const image = `<img src="${src}" alt="${escapeXml(`${plainText(row.description)}, ${row.date}`)}">`;
        return row.url ? `<a href="${escapeXml(row.url)}">${image}</a>` : image;
    });
    return `<p>${cards.join('')}</p>`;
}

export function formatActivity(rows, { style = 'MARKDOWN', outputMode = 'list', outputPath = 'README.md', cardsPath = 'activity-log', svgStyle, svgCss } = {}) {
    if (outputMode === 'svg') return renderList(rows, svgStyle, svgCss);
    if (outputMode === 'cards') return cardList(rows, outputPath, cardsPath);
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
