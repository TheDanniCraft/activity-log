import fs from 'node:fs';
import path from 'node:path';
import { buildActivityRows } from '../src/utils/activityRows.js';
import { WIDE_TEMPLATE } from '../src/utils/cardTemplates.js';
import { groupActivityEvents } from '../src/utils/groupEvents.js';
import { formatActivity } from '../src/utils/formatActivity.js';
import { previewEvents, previewOptions } from '../test/fixtures/previewEvents.js';

// Draws the example pictures for the README from made-up events, without calling GitHub.
const rows = buildActivityRows(groupActivityEvents(previewEvents).slice(0, 4), previewOptions);
const own = {
    svgStyle: { title: 'What I did last', background: '#f6ede3', text: '#140c13', muted: '#5b2a55', accent: '#e0261e', border: '#b9aca9', radius: 20, rotate: 0.5 },
    svgCss: '.card { stroke: #fff; stroke-width: 6; } .title { font-size: 27px; font-weight: 900; } .rule { stroke-dasharray: 5 5; }'
};
const files = {
    'card.svg': formatActivity(rows, { outputMode: 'svg' }),
    'card-styled.svg': formatActivity(rows, { outputMode: 'svg', ...own }),
    'template.svg': WIDE_TEMPLATE
};
fs.mkdirSync('examples', { recursive: true });
for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join('examples', name), content);
console.log(`Wrote ${Object.keys(files).length} files to examples/`);
