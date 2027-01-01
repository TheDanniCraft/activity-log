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

// Reads the output file from the commit that the update builds on, so edits made during the run are kept.
async function readRemoteFile(octokit, repository, ref) {
    const { data } = await octokit.rest.repos.getContent({ ...repository, path: getRepoRelativeOutputPath(outputPath), ref });
    if (data.type !== 'file' || data.encoding !== 'base64') {
        throw new Error('OUTPUT_PATH must point to a readable file');
    }
    return Buffer.from(data.content, 'base64').toString('utf-8');
}

// Update the requested output file, plus any extra files it needs, and push them as one commit.
async function updateOutput(activity, extraFiles = []) {
    try {
        if (!activity || activity.trim().length === 0) {
            warning('⚠️ No activity to update. The output file will not be changed.');
            return;
        }

        // Only show the result if ACT or dryRun is enabled
        if (process.env.ACT || dryRun) {
            if (outputMode !== 'svg') replaceActivitySection(fs.readFileSync(outputPath, 'utf-8'), activity);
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

        const content = outputMode === 'svg'
            ? activity
            : replaceActivitySection(await readRemoteFile(octokit, { owner, repo }, lastCommitSha), activity);
        const files = content === null ? extraFiles : [...extraFiles, { path: outputPath, content }];
        if (files.length === 0) {
            notice('📄 No changes in output, skipping...');
            return;
        }

        // Create a new tree with the updated output.
        const { data: newTree } = await octokit.rest.git.createTree({
            owner,
            repo,
            base_tree: treeSha,
            tree: files.map((file) => ({
                path: getRepoRelativeOutputPath(file.path),
                mode: '100644',
                type: 'blob',
                content: file.content
            }))
        });

        // The same tree means that every file already has this content.
        if (newTree.sha === treeSha) {
            notice('📄 No changes in output, skipping...');
            return;
        }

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
            sha: newCommit.sha,
            force: false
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
