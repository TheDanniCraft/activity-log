import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { groupActivityEvents } from '../src/utils/groupEvents.js';
import { formatActivity } from '../src/utils/formatActivity.js';
import { parseTemplate, renderCardFiles } from '../src/utils/svg.js';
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

test('count templates and private metadata stay consistent across modes', () => {
    const data = extractEventData({ ...push('secret'), public: false, count: 5 }, { PushEvent: '📝' }, true);
    assert.equal(applyTemplate('{emoji} {count} pushes to [{repo}]({url}) {ref}', data), '📝 5 pushes to a private repository');
    for (const outputMode of ['list', 'table', 'svg', 'card']) {
        const output = formatActivity([{ description: applyTemplate('{repo} {ref}', data), date: data.date, type: data.event_type, repo: data.repo, repoUrl: data.repo_url }], { outputMode });
        assert.doesNotMatch(output, /owner\/repo|secret|refs\/heads/);
    }
});

function config(inputs = {}) {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('INPUT_')));
    for (const [key, value] of Object.entries({ GITHUB_USERNAME: 'tester', GITHUB_TOKEN: 'dummy', EVENT_LIMIT: '10', OUTPUT_STYLE: 'MARKDOWN', ...inputs })) env[`INPUT_${key}`] = value;
    return spawnSync(process.execPath, ['--input-type=module', '-e', "const c = await import('./src/config.js'); console.log(JSON.stringify({mode:c.outputMode,path:c.outputPath,group:c.groupEvents,cards:c.cardPath,style:c.svgStyle,css:c.svgCss}));"], { env, encoding: 'utf8' });
}

test('configuration loads independently for each mode and keeps legacy paths', () => {
    for (const mode of ['list', 'table', 'svg', 'card']) {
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
    for (const inputs of [{ OUTPUT_MODE: 'bad' }, { GROUP_EVENTS: 'yes' }, { OUTPUT_MODE: 'svg', OUTPUT_PATH: 'README.md' }, { OUTPUT_PATH: 'out.svg' }, { OUTPUT_STYLE: 'SVG', OUTPUT_MODE: 'table' }, { OUTPUT_STYLE: 'SVG', OUTPUT_MODE: 'card' },
        { CARD_PATH: '../outside' }, { CARD_PATH: '/tmp' }, { SVG_CSS: '</style>' }, { SVG_STYLE: 'nope: 1' }, { SVG_STYLE: 'rotate: 90' }, { SVG_STYLE: 'dark: 5' }, { SVG_TEMPLATE: 'missing.svg' }, { SVG_TEMPLATE: 'action.yml' },
        { SVG_STYLE: 'text: "red; } * { display: none"' }, { SVG_STYLE: 'dark: { radius: 4 }' }]) {
        assert.notEqual(config(inputs).status, 0, JSON.stringify(inputs));
    }
});

test('fetch/group/render/commit pipeline handles pagination, filters, every mode, no-op and dry runs', () => {
    for (const mode of ['list', 'table', 'svg', 'card']) {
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
    for (const outputMode of ['list', 'table', 'svg', 'card']) {
        const output = formatActivity(rows, { outputMode });
        assert.doesNotMatch(output, /internal-secret|secret\/private-project|private-sha/);
    }
});

const entry = { ...row, event: '📝 Committed main', url: 'https://github.com/owner/repo/pull/1?a=1&b=2' };
const viewBoxes = files => files.map(file => file.content.match(/viewBox="0 (\d+) \d+ (\d+)"/).slice(1).map(Number));

test('the card is cut into strips without gaps, for wide screens and phones', () => {
    const files = renderCardFiles([entry, entry, entry], { cardPath: 'log' });
    for (const phone of [undefined, true]) {
        const strips = files.filter(file => file.phone === phone);
        assert.deepEqual(strips.map(file => file.name), ['top', '1', '2', '3', 'bottom']);
        let end = 0;
        for (const [from, height] of viewBoxes(strips)) {
            assert.equal(from, end);
            end = from + height;
        }
        assert.ok(strips.every(file => file.content.includes(`height="${end - (phone ? 20 : 36)}"`)), 'the card fits all entries');
    }
    assert.equal(files[1].path, 'log/1.svg');
    assert.equal(files[1].content.match(/class="row newest"/g).length, 1);
});

test('the card links every public entry, keeps private ones unlinked and uses relative paths', () => {
    const readme = formatActivity([entry, { ...entry, url: '' }], { outputMode: 'card', outputPath: 'docs/README.md', cardPath: 'my images/log' });
    assert.match(readme, /<a href="https:\/\/github\.com\/owner\/repo\/pull\/1\?a=1&amp;b=2"><picture><source media="\(max-width: 767px\)" srcset="\.\.\/my%20images\/log\/1-phone\.svg"><img src="\.\.\/my%20images\/log\/1\.svg"/);
    assert.equal(readme.match(/<a /g).length, 1);
    assert.match(readme, /alt="[^"]*, Oct 31, 2026"/);
    assert.match(formatActivity([{ ...entry, description: `Done on ${row.date}` }], { outputMode: 'card' }), /alt="Done on Oct 31, 2026"/);
    assert.doesNotMatch(readme, /\n/);
    for (const outputMode of ['card', 'svg']) assert.equal(formatActivity([], { outputMode }), '');
});

test('pictures escape and shorten text', () => {
    const svg = formatActivity([{ ...entry, event: '<script>& "hi"' + 'x'.repeat(200) }], { outputMode: 'svg', svgStyle: { title: 'A & B' } });
    assert.match(svg, /&lt;script&gt;&amp; &quot;hi&quot;x+…<\/text>/);
    assert.match(svg, />A &amp; B<\/text>/);
    assert.doesNotMatch(svg, /<script|foreignObject|\{\w+/i);
});

test('style and CSS reach the picture', () => {
    const svg = formatActivity([entry], { outputMode: 'svg', svgStyle: { background: '#ffcb2e', radius: 20, rotate: -1.5, dark: { background: '#140c13' } }, svgCss: '.event { fill: red; }' });
    assert.match(svg, /rx="20"/);
    assert.doesNotMatch(svg, /\.newest/);
    assert.match(formatActivity([entry], { outputMode: 'svg', svgStyle: { accent: 'red' } }), /\.newest \.event \{ fill: red; \}/);
    assert.match(svg, /rotate\(-1\.5deg\)/);
    assert.match(svg, /\.card \{ fill: #ffcb2e; \}[\s\S]*prefers-color-scheme: dark.*\.card \{ fill: #140c13; \}/);
    assert.match(svg, /\.event \{ fill: red; \}\n<\/style>/);
    assert.match(config({ SVG_STYLE: 'title: Hi\nbackground: "#fff"\nrotate: -1.5\ndark:\n  text: white' }).stdout, /"style":\{"background":"#fff","title":"Hi","dark":\{"text":"white"\},"rotate":-1.5\}/);
});

test('an own template is repeated per entry and replaces the phone version', () => {
    const svgTemplate = '<svg xmlns="http://www.w3.org/2000/svg" width="5" viewBox="0 0 100 50"><rect height="{height+2}"/><!--ROW y=10 height=30--><text>{index} {event:6} {repo} {type} {unknown}</text><!--/ROW--></svg>';
    const files = renderCardFiles([entry, entry], { svgTemplate });
    assert.deepEqual(viewBoxes(files), [[0, 10], [10, 30], [40, 30], [70, 10]]);
    assert.match(files[0].content, /^<svg width="100" height="10" viewBox="0 0 100 10" xmlns=/);
    assert.match(files[0].content, /<rect height="82"\/>/);
    assert.match(files[0].content, /translate\(0 30\)"><text>2 📝 Com… owner\/repo \{type\} \{unknown\}<\/text>/);
    assert.equal(renderCardFiles([entry], { svgTemplate, svgTemplatePhone: svgTemplate }).length, 6);
    for (const broken of ['<svg></svg>', '<svg viewBox="0 0 9 9"></svg>', svgTemplate.replace('height=30', 'height=300')]) assert.throws(() => parseTemplate(broken));
});
