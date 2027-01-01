import { warning } from '@actions/core';
import { buildActivityRows } from './activityRows.js';
import { groupActivityEvents } from './groupEvents.js';
import { createOctokit } from './octokit.js';
import {
    username,
    token,
    eventLimit,
    ignoreEvents,
    hideDetailsOnPrivateRepos,
    hidePrivateRepoActivity,
    eventEmojiMap,
    eventTemplate,
    groupEvents
} from '../config.js';

// Create an authenticated Octokit client
const octokit = createOctokit(token);
const commitBotCheckCache = new Map();

// Function to fetch starred repositories with pagination
async function fetchAllStarredRepos() {
    let starredRepos = [];
    let page = 1;

    while (true) {
        try {
            const { data: pageStarredRepos } = await octokit.rest.activity.listReposStarredByAuthenticatedUser({
                per_page: 100,
                page
            });

            if (pageStarredRepos.length === 0) {
                break;
            }

            starredRepos = starredRepos.concat(pageStarredRepos);
            page++;
        } catch (error) {
            throw new Error(`Error fetching starred repositories: ${error.message}`, { cause: error });
        }
    }

    // Create a set of starred repo names
    const starredRepoNames = new Set(starredRepos.map((repo) => `${repo.owner.login}/${repo.name}`));

    return { starredRepoNames };
}

// Function to check if the event was likely triggered by GitHub Actions or bots
async function isTriggeredByGitHubActions(event) {
    if (event?.type !== 'PushEvent') {
        return false;
    }

    // Regex patterns to match common GitHub Actions or bot identities
    const botPattern = /\[bot\]$|^github-actions$|^dependabot$|^dependabot\[bot\]$/i;

    const actorLogin = event?.actor?.login || '';
    if (botPattern.test(actorLogin)) return true;

    const sha = event.payload.head;
    const fullName = event.repo.name;

    if (!sha || !fullName) return false;

    const [owner, repo] = fullName.split('/');
    const cacheKey = `${fullName}#${sha}`;
    if (commitBotCheckCache.has(cacheKey)) {
        return commitBotCheckCache.get(cacheKey);
    }

    try {
        const { data: commit } = await octokit.rest.repos.getCommit({ owner, repo, ref: sha });

        // Check if the commit author name matches any of the bot patterns
        const fields = [
            commit?.author?.login,
            commit?.committer?.login,
            commit?.commit?.author?.name,
            commit?.commit?.author?.email,
            commit?.commit?.committer?.name,
            commit?.commit?.committer?.email,
        ].filter(Boolean);

        const isAutomated = fields.some((v) => botPattern.test(v));
        commitBotCheckCache.set(cacheKey, isAutomated);
        return isAutomated;
    } catch (error) {
        if (error.status === 404) {
            // Commit was force-pushed or deleted; skip bot-check and keep going
            return false;
        }

        // Never fail the workflow because of commit bot-detection lookups.
        // If this check fails, keep the event instead of aborting the run.
        warning(`Bot-check skipped for ${fullName}@${sha.slice(0, 7)}: ${error.message}`);
        return false;
    }
}

// Function to fetch all events with pagination and apply filtering
async function fetchEvents(page) {
    try {
        // When private activity is hidden, use the public-only timeline so private
        // events don't use up GitHub's 300-event window.
        const listEvents = hidePrivateRepoActivity
            ? octokit.rest.activity.listPublicEventsForUser
            : octokit.rest.activity.listEventsForAuthenticatedUser;

        const { data: events } = await listEvents({
            username,
            per_page: 100,
            page
        });

        if (events.length === 0) {
            warning('No more events available.');
            return events;
        }

        return events;
    } catch (error) {
        throw new Error(`Error fetching events: ${error.message}`, { cause: error });
    }
}

// Function to fetch and filter events
async function fetchActivityRows() {
    const { starredRepoNames } = await fetchAllStarredRepos();
    let page = 1;
    let allEvents = await fetchEvents(page);

    let filteredEvents = [];

    while (groupEvents || filteredEvents.length < eventLimit) {
        // Tell stars apart first, so that IGNORE_EVENTS sees the type that is displayed.
        const candidates = allEvents
            .map((event) => event.type === 'WatchEvent' && starredRepoNames.has(event.repo.name)
                ? { ...event, type: 'StarEvent' }
                : event)
            .filter((event) =>
                !ignoreEvents.includes(event.type) &&
                !(hidePrivateRepoActivity && event.public === false)
            );

        const keepFlags = await Promise.all(
            candidates.map(async (event) => !(await isTriggeredByGitHubActions(event)))
        );

        filteredEvents = candidates.filter((_, i) => keepFlags[i]);

        if (groupEvents || filteredEvents.length < eventLimit) {
            page++;
            if (page > 3) {
                warning(`Due to GitHub limitations, only the last ${allEvents.length} events (${filteredEvents.length} after filtering) will be displayed.`);
                break;
            }
            const additionalEvents = await fetchEvents(page);

            if (additionalEvents.length === 0) break;
            allEvents = allEvents.concat(additionalEvents);
        } else {
            break;
        }
    }

    filteredEvents = (groupEvents ? groupActivityEvents(filteredEvents) : filteredEvents).slice(0, eventLimit);

    const fetchedEventCount = filteredEvents.length;
    const totalFetchedEvents = allEvents.length;

    if (fetchedEventCount < eventLimit) {
        warning(`Only ${fetchedEventCount} activity rows are available from ${totalFetchedEvents} fetched events after filtering and grouping.`);
    }

    return buildActivityRows(filteredEvents, { eventEmojiMap, eventTemplate, hideDetailsOnPrivateRepos });
}

export {
    fetchActivityRows,
};
