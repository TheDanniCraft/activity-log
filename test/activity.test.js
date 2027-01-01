import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { groupActivityEvents } from '../src/utils/groupEvents.js';
import { formatActivity } from '../src/utils/formatActivity.js';
import { renderCards, wrapText } from '../src/utils/svg.js';
import { buildActivityRows } from '../src/utils/activityRows.js';
import { previewEvents, previewOptions } from './fixtures/previewEvents.js';
import { applyTemplate, extractEventData } from '../src/utils/templateEngine.js';

const push = (id, repo = 'owner/repo', ref = 'refs/heads/main') => ({
    id, type: 'PushEvent', repo: { name: repo }, actor: { login: 'owner' },
    public: true, created_at: '2026-10-31T12:00:00Z', payload: { ref, head: id }
});
const row = { date: 'Oct 31, 2026', type: 'PushEvent', repo: 'owner/repo', repoUrl: 'https://github.com/owner/repo', description: '📝 Committed to [owner/repo](https://github.com/owner/repo)' };

test('groups nonadjacent pushes in newest-first order without mutating input', () => {
    const events = [push('3'), push('2', 'owner/other'), push('1')];
    const grouped = groupActivityEvents(events);
    assert.deepEqual(grouped.map(event => [event.id, event.count]), [['3', 2], ['2', 1]]);
    assert.equal(events[0].count, undefined);
    assert.equal(grouped[0].payload.head, '3');
});

test('separates branches, repositories, actors and visibility; deduplicates IDs', () => {
    const events = [push('1'), push('2', 'owner/other'), push('3', 'owner/repo', 'refs/heads/dev'),
        { ...push('4'), public: false }, { ...push('5'), actor: { login: 'other' } }, push('1')];
    assert.equal(groupActivityEvents(events).length, 5);
    assert.ok(groupActivityEvents(events).every(event => event.count === 1));
});

test('preserves distinct non-push events even on the same issue', () => {
    const events = ['1', '2'].map(id => ({ ...push(id), type: 'IssueCommentEvent', payload: { issue: { number: 5 } } }));
    assert.equal(groupActivityEvents(events).length, 2);
});

test('retains list output and supports HTML and table layouts', () => {
    assert.equal(formatActivity([row]), `1. ${row.description}`);
    assert.match(formatActivity([row], { style: 'HTML' }), /<ol>\n<li>📝 Committed to <a href=/);
    assert.match(formatActivity([row], { outputMode: 'table' }), /\| Date \| Event \| Repository \| Description \|/);
    assert.match(formatActivity([row], { outputMode: 'table', style: 'HTML' }), /<thead><tr><th>Date<\/th>/);
    assert.match(formatActivity([{ ...row, description: 'a | b\nc' }], { outputMode: 'table' }), /a &#124; b<br>c/);
});

test('SVG is transparent, selectable, escaped, deterministic and wraps long words', () => {
    const svg = formatActivity([{ ...row, description: '<script>& "hello" <SCRIPT>alert(1)</SCRIPT> ' + 'x'.repeat(210) }], { outputMode: 'svg' });
    assert.match(svg, /&lt;script&gt;&amp; &quot;hello&quot;/);
    assert.doesNotMatch(svg, /<script\b|<rect\b|foreignObject/i);
    assert.match(svg, /dominant-baseline="hanging"/);
    assert.ok(wrapText('x'.repeat(210)).every(line => Array.from(line).length <= 80));
    assert.match(formatActivity([], { outputMode: 'svg' }), /<svg/);
});

test('SVG wraps descriptions beneath the text rather than the number column', () => {
    const svg = formatActivity(Array.from({ length: 12 }, () => ({ ...row, description: 'word '.repeat(35) })), { outputMode: 'svg' });
    const lines = [...svg.matchAll(/class="description" x="(\d+)"/g)];
    assert.ok(lines.length > 12);
    assert.ok(lines.every(match => match[1] === '60'));
    assert.match(svg, /class="ordinal" x="48"[^>]+text-anchor="end"/);
});

test('count templates and private metadata stay consistent across modes', () => {
    const data = extractEventData({ ...push('secret'), public: false, count: 5 }, { PushEvent: '📝' }, true);
    assert.equal(applyTemplate('{emoji} {count} pushes to [{repo}]({url}) {ref}', data), '📝 5 pushes to a private repository');
    for (const outputMode of ['list', 'table', 'svg', 'cards']) {
        const output = formatActivity([{ description: applyTemplate('{repo} {ref}', data), date: data.date, type: data.event_type, repo: data.repo, repoUrl: data.repo_url }], { outputMode });
        assert.doesNotMatch(output, /owner\/repo|secret|refs\/heads/);
    }
});

function config(inputs = {}) {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('INPUT_')));
    for (const [key, value] of Object.entries({ GITHUB_USERNAME: 'tester', GITHUB_TOKEN: 'dummy', EVENT_LIMIT: '10', OUTPUT_STYLE: 'MARKDOWN', ...inputs })) env[`INPUT_${key}`] = value;
    return spawnSync(process.execPath, ['--input-type=module', '-e', "const c = await import('./src/config.js'); console.log(JSON.stringify({mode:c.outputMode,path:c.outputPath,group:c.groupEvents,cards:c.cardsPath,style:c.svgStyle,css:c.svgCss}));"], { env, encoding: 'utf8' });
}

test('configuration loads independently for each mode and keeps legacy paths', () => {
    for (const mode of ['list', 'table', 'svg', 'cards']) {
        const result = config({ OUTPUT_MODE: mode });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, new RegExp(`"mode":"${mode}"`));
    }
    assert.match(config({ README_PATH: 'legacy.md' }).stdout, /"path":"legacy.md"/);
    assert.match(config({ OUTPUT_PATH: 'new.md', README_PATH: 'legacy.md' }).stdout, /"path":"new.md"/);
    assert.match(config({ OUTPUT_STYLE: 'SVG' }).stdout, /"mode":"svg","path":"activity-log.svg"/);
    assert.match(config({ GROUP_EVENTS: 'true' }).stdout, /"group":true/);
});

test('rejects invalid modes, booleans and incompatible extensions', () => {
    for (const inputs of [{ OUTPUT_MODE: 'bad' }, { GROUP_EVENTS: 'yes' }, { OUTPUT_MODE: 'svg', OUTPUT_PATH: 'README.md' }, { OUTPUT_PATH: 'out.svg' }, { OUTPUT_STYLE: 'SVG', OUTPUT_MODE: 'table' }, { OUTPUT_STYLE: 'SVG', OUTPUT_MODE: 'cards' },
        { CARDS_PATH: '../outside' }, { CARDS_PATH: '/tmp' }, { SVG_CSS: '</style>' }, { SVG_STYLE: 'nope: 1' }, { SVG_STYLE: 'rotate: 90' }, { SVG_STYLE: 'dark: 5' },
        { SVG_STYLE: 'text: "red; } * { display: none"' }, { SVG_STYLE: 'dark: { radius: 4 }' }]) {
        assert.notEqual(config(inputs).status, 0, JSON.stringify(inputs));
    }
});

test('fetch/group/render/commit pipeline handles pagination, filters, every mode, no-op and dry runs', () => {
    for (const mode of ['list', 'table', 'svg', 'cards']) {
        for (const scenario of ['changed', 'same', 'dry']) {
            const result = spawnSync(process.execPath, ['--experimental-test-module-mocks', 'test/fixtures/run-action.mjs', mode, scenario], { encoding: 'utf8' });
            assert.ifError(result.error);
            assert.equal(result.status, 0, `${mode}/${scenario}: ${result.stderr}\n${result.stdout}`);
            assert.match(result.stdout, /Integration passed/);
        }
    }
});


test('shared event rows cover varied events and redact private details before every layout', () => {
    const rows = buildActivityRows(groupActivityEvents(previewEvents), previewOptions);
    assert.equal(rows.length, 13);
    assert.match(rows[0].description, /3×/);
    assert.ok(rows.some(row => row.description.includes('Merged PR')));
    const privateRow = rows.find(row => row.repo === 'a private repository');
    assert.match(privateRow.description, /Committed in a private repository/);
    for (const outputMode of ['list', 'table', 'svg', 'cards']) {
        const output = formatActivity(rows, { outputMode });
        assert.doesNotMatch(output, /internal-secret|secret\/private-project|private-sha/);
    }
});

test('cards link every public entry, keep private ones unlinked and use relative paths', () => {
    const rows = [{ ...row, url: 'https://github.com/owner/repo/pull/1?a=1&b=2' }, { ...row, url: '' }];
    const readme = formatActivity(rows, { outputMode: 'cards', outputPath: 'docs/README.md', cardsPath: 'my images/log' });
    assert.match(readme, /^<p><a href="https:\/\/github\.com\/owner\/repo\/pull\/1\?a=1&amp;b=2"><img src="\.\.\/my%20images\/log\/1\.svg" alt="[^"]+"><\/a><img src="\.\.\/my%20images\/log\/2\.svg" alt="[^"]+"><\/p>$/);
    assert.equal(formatActivity([], { outputMode: 'cards' }), '');
});

test('cards share one size, mark the newest entry and shorten long text', () => {
    const cards = renderCards([row, { ...row, description: 'word '.repeat(60) }, row]);
    const sizes = cards.map(card => card.match(/viewBox="([^"]+)"/)[1]);
    assert.equal(new Set(sizes).size, 1);
    assert.deepEqual(cards.map(card => card.includes('class="entry newest"')), [true, false, false]);
    assert.equal(cards[1].match(/class="description"/g).length, 3);
    assert.match(cards[1], /…<\/text>/);
    assert.match(cards[0], /class="date"[^>]*>Oct 31, 2026</);
    assert.doesNotMatch(renderCards([{ ...row, description: `Done on ${row.date}` }])[0], /class="date"/);
});

test('style and CSS reach both picture outputs', () => {
    const style = { background: '#ffcb2e', radius: 20, rotate: 2, dark: { background: '#140c13' } };
    for (const svg of [renderCards([row, row], style, '.description { fill: red; }')[1], formatActivity([row], { outputMode: 'svg', svgStyle: style, svgCss: '.description { fill: red; }' })]) {
        assert.match(svg, /rx="20"/);
        assert.match(svg, /\.card \{ fill: #ffcb2e; \}.*prefers-color-scheme: dark.*\.card \{ fill: #140c13; \}/);
        assert.match(svg, /rotate\(-?2 /);
        assert.match(svg, /\.description \{ fill: red; \}<\/style>/);
    }
    assert.match(config({ SVG_STYLE: 'background: "#fff"\nrotate: -1.5\ndark:\n  text: white' }).stdout, /"style":\{"background":"#fff","dark":\{"text":"white"\},"rotate":-1.5\}/);
});
