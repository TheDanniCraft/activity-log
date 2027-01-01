import fs from 'fs';
import path from 'path';
import { notice, setFailed, warning } from '@actions/core';
import { context } from '@actions/github';
import { commitMessage, outputMode, outputPath, token, dryRun } from '../config.js';
import { createOctokit } from './octokit.js';

// Helper function for debug output logic
function logDebugActivity(activity) {
    if (process.env.ACT) {
        notice('🚧 Act-Debug mode enabled');
    } else if (dryRun) {
        notice('🚧 Dry run mode enabled');
    }

    if (process.env.ACT || dryRun) {
        console.log(activity);
    }
}

function getRepoRelativeOutputPath(filePath) {
    const normalized = filePath.replace(/\\/g, '/');

    if (!path.isAbsolute(filePath)) {
        return normalized.replace(/^\.\//, '');
    }

    const workspace = process.env.GITHUB_WORKSPACE;
    if (workspace) {
        const normalizedWorkspace = workspace.replace(/\\/g, '/').replace(/\/+$/, '');
        if (normalized.toLowerCase().startsWith(`${normalizedWorkspace.toLowerCase()}/`)) {
            return normalized.slice(normalizedWorkspace.length + 1);
        }
    }

    // Fallback for absolute paths outside workspace context.
    return path.basename(normalized);
}

function replaceActivitySection(content, activity) {
    const startMarker = '<!--START_SECTION:activity-->';
    const endMarker = '<!--END_SECTION:activity-->';
    const start = content.indexOf(startMarker);
    const end = content.indexOf(endMarker);
    if (start === -1 || end === -1 || start > end) {
        throw new Error('Section markers not found or invalid in output file.');
    }
    const previous = content.substring(start + startMarker.length, end).trim();
    if (previous.replace(/\s+/g, ' ').trim() === activity.replace(/\s+/g, ' ').trim()) {
        return null;
    }
    return `${content.substring(0, start + startMarker.length)}\n${activity}\n${content.substring(end)}`;
}

// Returns the files that differ from the checked-out repository.
function prepareOutput(activity, extraFiles) {
    const read = (file) => fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null;
    const changed = extraFiles.filter((file) => read(file.path) !== file.content);
    const content = outputMode === 'svg' ? activity : replaceActivitySection(fs.readFileSync(outputPath, 'utf-8'), activity);
    if (content !== null && content !== read(outputPath)) {
        changed.push({ path: outputPath, content });
    }
    return changed;
}

// Update the requested output file, plus any extra files it needs, and push them as one commit.
async function updateOutput(activity, extraFiles = []) {
    try {
        if (!activity || activity.trim().length === 0) {
            warning('⚠️ No activity to update. The output file will not be changed.');
            return;
        }

        const changedFiles = prepareOutput(activity, extraFiles);
        if (changedFiles.length === 0) {
            notice('📄 No changes in output, skipping...');
            logDebugActivity(activity);
            return;
        }

        // Log debug activity and skip update if ACT or dryRun is enabled
        if (process.env.ACT || dryRun) {
            logDebugActivity(activity);
            return;
        }

        // Use @actions/github to commit and push changes
        const octokit = createOctokit(token);
        const { owner, repo } = context.repo;
        const branch = context.ref.replace('refs/heads/', '');

        // Get the last commit SHA
        const { data: refData } = await octokit.rest.git.getRef({
            owner,
            repo,
            ref: `heads/${branch}`
        });

        const lastCommitSha = refData.object.sha;

        // Get the tree SHA
        const { data: commitData } = await octokit.rest.git.getCommit({
            owner,
            repo,
            commit_sha: lastCommitSha
        });

        const treeSha = commitData.tree.sha;

        // Create a new tree with the updated output.
        const { data: newTree } = await octokit.rest.git.createTree({
            owner,
            repo,
            base_tree: treeSha,
            tree: changedFiles.map((file) => ({
                path: getRepoRelativeOutputPath(file.path),
                mode: '100644',
                type: 'blob',
                content: file.content
            }))
        });

        notice('✅ Output generated successfully!');

        // Create a new commit with the author set to github-actions[bot]
        const { data: newCommit } = await octokit.rest.git.createCommit({
            owner,
            repo,
            message: commitMessage,
            tree: newTree.sha,
            parents: [lastCommitSha],
            author: {
                name: 'github-actions[bot]',
                email: 'github-actions[bot]@users.noreply.github.com',
                date: new Date().toISOString()
            }
        });

        // Update the reference to point to the new commit
        await octokit.rest.git.updateRef({
            owner,
            repo,
            ref: `heads/${branch}`,
            sha: newCommit.sha
        });

        // Construct the commit URL
        const commitUrl = `https://github.com/${owner}/${repo}/commit/${newCommit.sha}`;
        notice(`✅ Changes pushed to the repository! Commit: ${commitUrl}`);
    } catch (error) {
        setFailed(`❌ Error updating output: ${error.message}`);
    }
}

export {
    updateOutput,
};
