import fs from 'node:fs';
import path from 'node:path';
import { buildActivityRows } from '../src/utils/activityRows.js';
import { groupActivityEvents } from '../src/utils/groupEvents.js';
import { formatActivity } from '../src/utils/formatActivity.js';
import { renderCards } from '../src/utils/svg.js';
import { previewEvents, previewOptions } from '../test/fixtures/previewEvents.js';

// Draws the example pictures for the README from made-up events, without calling GitHub.
const events = groupActivityEvents(previewEvents).slice(0, 4);
const rows = buildActivityRows(events, previewOptions);
const cardRows = buildActivityRows(events, { ...previewOptions, eventTemplate: previewOptions.eventTemplate.replace(' on {date}', '') });
const styled = {
    style: { background: '#ffcb2e', text: '#140c13', muted: '#5b2a55', accent: '#e0261e', border: '#ffffff', radius: 18, rotate: 1.5 },
    css: '.card { stroke-width: 6; } .description { font-weight: 800; }'
};
const files = { 'activity-log.svg': formatActivity(rows, { outputMode: 'svg' }) };
renderCards(cardRows).forEach((card, index) => { files[`cards/${index + 1}.svg`] = card; });
renderCards(cardRows, styled.style, styled.css).forEach((card, index) => { files[`styled/${index + 1}.svg`] = card; });

for (const [name, content] of Object.entries(files)) {
    const file = path.join('examples', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
}
console.log(`Wrote ${Object.keys(files).length} files to examples/`);
