import { readFileSync } from 'fs';
import { getInput, notice, setFailed } from '@actions/core';
import { parse } from 'yaml';
import { parseTemplate, SVG_COLORS } from './utils/svg.js';

function processIgnoreEvents(value) {
    if (!value || value.trim() === '') {
        return [];
    }

    try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
            return parsed
                .map((event) => String(event).trim())
                .filter(Boolean);
        }
    } catch {
        // Fallback for non-JSON comma-separated input.
    }

    return value
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((event) => event.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
}

function processEventLimit(value) {
    const limit = parseInt(value, 10);
    if (isNaN(limit)) {
        setFailed('❌ EVENT_LIMIT is not a number');
        process.exit(1);
    }
    if (limit < 1) {
        setFailed('❌ EVENT_LIMIT cannot be smaller than 1');
        process.exit(1);
    }
    if (limit > 250) {
        setFailed('❌ EVENT_LIMIT cannot be greater than 250.');
        process.exit(1);
    }
    return limit;
}

function processStyle(value) {
    const style = value.trim().toUpperCase();

    if (!["MARKDOWN", "HTML", "SVG"].includes(style)) {
        setFailed('❌ OUTPUT_STYLE must be MARKDOWN, HTML or SVG');
        process.exit(1);
    }

    return style;
}

function processBooleanInput(value, inputName) {
    if (value === undefined || value === '') {
        return false;
    }

    const boolValue = value.trim().toLowerCase();

    if (!['true', 'false'].includes(boolValue)) {
        setFailed(`❌ ${inputName} must be "true" or "false"`);
        process.exit(1);
    }

    return boolValue === 'true';
}

function processEventTemplate(value) {
    if (!value || value.trim() === '') {
        notice('ℹ️ No custom EVENT_TEMPLATE provided, using default event descriptions.');
        return null;
    }
    const template = value.trim();
    notice(`🧩 Using EVENT_TEMPLATE: ${template}`);
    return template;
}

function processEventEmojiMap(value) {
    const map = {
        PushEvent: "📝",
        CreateEvent: "🎉",
        DeleteEvent: "🗑️",
        IssuesEvent: {
            opened: "🆕",
            edited: "🔧",
            closed: "❌",
            reopened: "🔄",
            assigned: "👤",
            unassigned: "👤",
            labeled: "🏷️",
            unlabeled: "🏷️",
        },
        PullRequestEvent: {
            opened: "📥",
            edited: "📝",
            closed: "❌",
            merged: "🔀",
            reopened: "🔄",
            assigned: "👤",
            unassigned: "👤",
            review_requested: "🔍",
            review_request_removed: "🔍",
            labeled: "🏷️",
            unlabeled: "🏷️",
            synchronize: "🔄",
        },
        ReleaseEvent: {
            draft: "✏️",
            published: "🚀",
        },
        ForkEvent: "🍴",
        CommitCommentEvent: "🗣",
        IssueCommentEvent: "🗣",
        PullRequestReviewEvent: "🔎",
        PullRequestReviewCommentEvent: "🗣",
        PullRequestReviewThreadEvent: "🧵",
        RepositoryEvent: "📋",
        WatchEvent: "🔔",
        StarEvent: "⭐",
        PublicEvent: "🌍",
        GollumEvent: "📝",
    };

    if (!value || (typeof value === 'string' && value.trim() === '')) {
        notice('ℹ️ No custom emoji mapping provided, using default emojis.');
        return map;
    }

    if (typeof value === 'string') {
        let userMap;
        try {
            userMap = parse(value);
        } catch (error) {
            setFailed(`❌ Failed to parse user-provided EVENT_EMOJI_MAP YAML: ${error.message}`);
            process.exit(1);
        }

        Object.keys(userMap).forEach(event => {
            let userValue = userMap[event];
            // If the value is a string, attempt to parse it as YAML to handle nested objects
            if (typeof userValue === 'string') {
                try {
                    userValue = parse(userValue);
                } catch (error) {
                    setFailed(`❌ Failed to parse nested YAML structure in EVENT_EMOJI_MAP for "${event}": ${error.message}`);
                    process.exit(1);
                }
            }
            if (typeof map[event] === 'object' && typeof userValue === 'string') {
                setFailed(`❌ EVENT_EMOJI_MAP for "${event}" must be an object, not a string`);
                process.exit(1);
            }
            if (typeof map[event] === 'object' && typeof userValue === 'object') {
                Object.assign(map[event], userValue);
            } else {
                map[event] = userValue;
            }
        });
    }

    notice(`🔣 Using event emoji map keys: ${JSON.stringify(map)}`);
    return map;
}

function fail(message) {
    setFailed(`❌ ${message}`);
    process.exit(1);
}

function processOutputMode(value, outputStyle) {
    const mode = (value || 'list').trim().toLowerCase();
    if (!['list', 'table', 'svg', 'card'].includes(mode)) {
        fail('OUTPUT_MODE must be list, table, svg or card');
    }
    if (outputStyle !== 'SVG') return mode;
    if (['table', 'card'].includes(mode)) {
        fail(`OUTPUT_STYLE SVG cannot be combined with OUTPUT_MODE ${mode}`);
    }
    return 'svg';
}

function processOutputPath(value, mode) {
    const path = value || (mode === 'svg' ? 'activity-log.svg' : 'README.md');
    if ((mode === 'svg') !== /\.svg$/i.test(path)) {
        fail('OUTPUT_PATH must end in .svg for OUTPUT_MODE svg and must not end in .svg for everything else');
    }
    return path;
}

function processCardPath(value) {
    const path = (value || 'activity-log').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
    if (!path || /^\/|^[a-z]:/i.test(path) || path.split('/').some((part) => ['', '.', '..'].includes(part))) {
        fail('CARD_PATH must be a folder inside the repository');
    }
    return path;
}

// Colors end up in a stylesheet, so only plain CSS colors are allowed.
function processSvgColors(values, name) {
    return Object.fromEntries(SVG_COLORS.filter((key) => values[key] !== undefined).map((key) => {
        const color = String(values[key]).trim();
        if (!/^(#[\da-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d\s.,%/]+\))$/i.test(color)) {
            fail(`${name}.${key} must be a CSS color, for example "#ffcb2e"`);
        }
        return [key, color];
    }));
}

function processSvgStyle(value) {
    if (!value || value.trim() === '') return {};
    let input;
    try {
        input = parse(value);
    } catch (error) {
        fail(`Failed to parse SVG_STYLE YAML: ${error.message}`);
    }
    const isMap = (entry) => entry && typeof entry === 'object' && !Array.isArray(entry);
    if (!isMap(input) || (input.dark !== undefined && !isMap(input.dark))) {
        fail('SVG_STYLE and SVG_STYLE.dark must be YAML objects');
    }

    const numbers = { radius: [0, 100], rotate: [-2, 2] };
    const unknown = [
        ...Object.keys(input).filter((key) => ![...SVG_COLORS, ...Object.keys(numbers), 'title', 'dark'].includes(key)),
        ...Object.keys(input.dark || {}).filter((key) => !SVG_COLORS.includes(key)).map((key) => `dark.${key}`)
    ];
    if (unknown.length) fail(`SVG_STYLE does not know ${unknown.join(', ')}`);

    const result = processSvgColors(input, 'SVG_STYLE');
    if (input.title !== undefined) result.title = String(input.title);
    if (input.dark) result.dark = processSvgColors(input.dark, 'SVG_STYLE.dark');
    for (const [key, [min, max]] of Object.entries(numbers)) {
        if (input[key] === undefined) continue;
        if (typeof input[key] !== 'number' || !(input[key] >= min && input[key] <= max)) {
            fail(`SVG_STYLE.${key} must be a number from ${min} to ${max}`);
        }
        result[key] = input[key];
    }
    return result;
}

function processSvgCss(value) {
    if (value.includes('<')) fail('SVG_CSS cannot contain "<"');
    return value.trim();
}

function processSvgTemplate(value, inputName) {
    if (!value) return '';
    try {
        const template = readFileSync(value, 'utf-8');
        parseTemplate(template);
        return template;
    } catch (error) {
        fail(`${inputName} ${error.code === 'ENOENT' ? `was not found at ${value}` : error.message}`);
    }
}

// Load inputs from GitHub Actions
const username = getInput('GITHUB_USERNAME', { required: true });
const token = getInput('GITHUB_TOKEN', { required: true });
const eventLimit = processEventLimit(getInput('EVENT_LIMIT'));
const style = processStyle(getInput('OUTPUT_STYLE'));
const ignoreEvents = processIgnoreEvents(getInput('IGNORE_EVENTS'));
const hideDetailsOnPrivateRepos = processBooleanInput(getInput('HIDE_DETAILS_ON_PRIVATE_REPOS'), 'HIDE_DETAILS_ON_PRIVATE_REPOS');
const hidePrivateRepoActivity = processBooleanInput(getInput('HIDE_PRIVATE_REPO_ACTIVITY'), 'HIDE_PRIVATE_REPO_ACTIVITY');
const groupEvents = processBooleanInput(getInput('GROUP_EVENTS'), 'GROUP_EVENTS');
const outputMode = processOutputMode(getInput('OUTPUT_MODE'), style);
const outputPath = processOutputPath(getInput('OUTPUT_PATH') || getInput('README_PATH'), outputMode);
const cardPath = processCardPath(getInput('CARD_PATH'));
const svgStyle = processSvgStyle(getInput('SVG_STYLE'));
const svgCss = processSvgCss(getInput('SVG_CSS'));
const svgTemplate = processSvgTemplate(getInput('SVG_TEMPLATE'), 'SVG_TEMPLATE');
const svgTemplatePhone = processSvgTemplate(getInput('SVG_TEMPLATE_PHONE'), 'SVG_TEMPLATE_PHONE');
const commitMessage = getInput('COMMIT_MESSAGE');
const eventEmojiMap = processEventEmojiMap(getInput('EVENT_EMOJI_MAP'));
const eventTemplate = processEventTemplate(getInput('EVENT_TEMPLATE'));
const dryRun = processBooleanInput(getInput('DRY_RUN'), 'DRY_RUN');

export {
    username,
    token,
    eventLimit,
    style,
    ignoreEvents,
    hideDetailsOnPrivateRepos,
    hidePrivateRepoActivity,
    groupEvents,
    outputMode,
    outputPath,
    cardPath,
    svgStyle,
    svgCss,
    svgTemplate,
    svgTemplatePhone,
    commitMessage,
    eventEmojiMap,
    eventTemplate,
    dryRun,
};
