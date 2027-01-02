<!-- portal:top:start -->
<p align="center"><sub>The top place in this README is free. <a href="https://donate.thedannicraft.de/top/activity-log">Put your logo here</a></sub></p>
<!-- portal:top:end -->

<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo/logo-dark.svg">
    <img src="brand/logo/logo-light.svg" alt="Activity Log" width="420">
  </picture>
</h1>

<p align="center"><strong>Your README, always up to date.</strong><br>A GitHub Action that writes your latest GitHub activity into your README.</p>

<p align="center">
  <a href="https://github.com/marketplace/actions/github-activity-log"><img src="https://img.shields.io/badge/GitHub-Marketplace-2da44e?style=flat-square" alt="GitHub Marketplace"></a>
  <img src="https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/TheDanniCraft/endpoints/refs/heads/master/badge/activity-log.json&style=flat-square&color=2da44e" alt="Number of users">
  <!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->
<a href="#contributors"><img src="https://img.shields.io/github/all-contributors/TheDanniCraft/activity-log?style=flat-square&color=2da44e" alt="All Contributors"></a>
<!-- ALL-CONTRIBUTORS-BADGE:END -->
</p>

## What it looks like

This list is live. The action updates it every 30 minutes.

<!--START_SECTION:activity-->
1. 🚀 Committed to master in [TheDanniCraft/widgetbee](https://github.com/TheDanniCraft/widgetbee/commit/cc04109a5076e1f53d90d9182071c66f8832718b) on Jan 1, 2027 (10×)
2. 🚀 Committed to master in [TheDanniCraft/datadeal](https://github.com/TheDanniCraft/datadeal/commit/f80f4fe4a9ae882fef9c84cd1a48caf292274d47) on Jan 1, 2027 (13×)
3. ✨ Created a new branch ci/releases in [TheDanniCraft/widgetbee](https://github.com/TheDanniCraft/widgetbee/tree/ci/releases) on Jan 1, 2027
4. 🚀 Published release v1.12.0 in [TheDanniCraft/widgetbee](https://github.com/TheDanniCraft/widgetbee/releases/tag/v1.12.0) on Jan 2, 2027
5. 🚀 Committed to bugfix/activity-regressions in [TheDanniCraft/activity-log](https://github.com/TheDanniCraft/activity-log/commit/23100e9ee484a8a1f1d626461485d636ddb944e1) on Jan 1, 2027 (2×)
<!--END_SECTION:activity-->

Commits, pull requests, issues, reviews, comments, stars, forks, releases and more: you choose [what shows up](#events) and [how it looks](#make-it-yours).

## Quick start

**1. Mark the place in your `README.md`**

```markdown
<!--START_SECTION:activity-->
<!--END_SECTION:activity-->
```

**2. Create a token**

[Create a personal access token](https://github.com/settings/tokens/new?description=Github%20Activity%20Log%20(TheDanniCraft/activity-log)&scopes=repo) (the link fills in everything you need) and copy it. Then save it in your repository under **Settings > Secrets and variables > Actions** as a new secret named `TOKEN`.

The `repo` scope also includes your private activity. You decide [how much of it is shown](#private-activity).

**3. Add the workflow** as `.github/workflows/activity-log.yml`

```yml
name: Update GitHub Activity

on:
  schedule:
    - cron: "*/30 * * * *" # every 30 minutes
  workflow_dispatch: # lets you start it by hand

permissions:
  contents: write

jobs:
  update-activity:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: TheDanniCraft/activity-log@v1
        with:
          GITHUB_USERNAME: "your-username"
          GITHUB_TOKEN: ${{ secrets.TOKEN }}
```

That's it. Start the workflow once by hand or wait for the next run.

## Sponsors

Activity Log is free and open source. Sponsors and backers help keep it that way.

<!-- portal:sponsors:start -->
<p align="center"><strong>Backers</strong></p>
<p align="center">
  <a href="https://donate.thedannicraft.de/"><img src="https://donate.thedannicraft.de/readme/join.svg" alt="Become a backer or sponsor" title="Become a backer or sponsor" height="40"></a>
</p>
<!-- portal:sponsors:end -->

## Inputs

Only `GITHUB_USERNAME` and `GITHUB_TOKEN` are required. The token has to belong to that user.

| Input | What it does | Default |
| --- | --- | --- |
| `EVENT_LIMIT` | How many entries are shown, up to 250 | `10` |
| `GROUP_EVENTS` | Combines repeated pushes to the same branch into one entry | `false` |
| `OUTPUT_MODE` | `list`, `table`, [`card` or `svg`](#pictures) | `list` |
| `OUTPUT_STYLE` | `MARKDOWN` or `HTML`, for `list` and `table` | `MARKDOWN` |
| `IGNORE_EVENTS` | Events to leave out, as a JSON array such as `["PushEvent", "ForkEvent"]` | `[]` |
| `EVENT_TEMPLATE` | The [template](#make-it-yours) for every entry | see below |
| `EVENT_EMOJI_MAP` | Your own [emojis](#make-it-yours) for each event | built-in emojis |
| `HIDE_DETAILS_ON_PRIVATE_REPOS` | Hides branch and tag names of private repositories | `false` |
| `HIDE_PRIVATE_REPO_ACTIVITY` | Leaves out [private activity](#private-activity) completely | `false` |
| `OUTPUT_PATH` | The file to update. Replaces `README_PATH`, which still works. | `README.md`, for `svg` `activity-log.svg` |
| `CARD_PATH` | The folder for the files of the [card](#pictures) | `activity-log` |
| `SVG_STYLE` | Colours and shape of the [pictures](#pictures) | GitHub's colours |
| `SVG_CSS` | Your own CSS for the [pictures](#pictures) | empty |
| `SVG_TEMPLATE`, `SVG_TEMPLATE_PHONE` | Your own drawing for the [pictures](#pictures) | built-in card |
| `COMMIT_MESSAGE` | The message of the update commit | `Update README.md with latest activity` |
| `DRY_RUN` | Shows the result in the log without committing | `false` |

## Make it yours

**Template.** `EVENT_TEMPLATE` sets the wording of every entry. This is the default:

```yaml
EVENT_TEMPLATE: "{emoji} {action} {subject} {ref} {number} {verb} [{repo}]({url})"
```

<details>
<summary>All placeholders</summary>

| Placeholder | Meaning | Example |
| --- | --- | --- |
| `{emoji}` | Emoji of the event | `🚀` |
| `{event_type}` | GitHub's name of the event | `PushEvent` |
| `{action}` | What happened | `Committed`, `Opened`, `Merged` |
| `{subject}` | What it happened to | `PR`, `issue`, `release` |
| `{verb}` | Connecting word, can be empty | `to`, `in` |
| `{repo}` | Repository, or `a private repository` | `TheDanniCraft/activity-log` |
| `{repo_url}` | Link to the repository | `https://github.com/TheDanniCraft/activity-log` |
| `{url}` | Link to the commit, issue or pull request, otherwise to the repository | |
| `{number}` | Number of the issue or pull request | `#110` |
| `{ref}` | Branch or tag | `main`, `v1.2.0` |
| `{ref_type}` | Kind of ref | `branch`, `tag`, `repository` |
| `{date}` | Date in UTC | `Mar 10, 2026` |
| `{count}` | How many events an entry stands for, see `GROUP_EVENTS` | `3` |

</details>

**Emojis.** Change only the ones you want:

```yaml
EVENT_EMOJI_MAP: |
  PushEvent: "🚀"
  CreateEvent: "✨"
  IssuesEvent: |
    opened: "🆕"
    closed: "✅"
```

## Pictures

With `OUTPUT_MODE: card` your activity becomes one card and every line on it stays clickable. It goes into your README between the same two comments as the list, with a narrow version for phones.

![Example card with GitHub's colours](examples/card.svg)

Change the colours and the shape with `SVG_STYLE` and everything else with your own CSS:

![The same card with its own colours, title and CSS](examples/card-styled.svg)

```yaml
OUTPUT_MODE: card
GROUP_EVENTS: true
SVG_STYLE: |
  title: What I did last
  background: "#f6ede3"
  text: "#140c13"
  muted: "#5b2a55"
  border: "#b9aca9"
  radius: 20
  rotate: 0.5
SVG_CSS: |
  .card { stroke: #fff; stroke-width: 6; }
  .title { font-size: 27px; font-weight: 900; }
  .rule { stroke-dasharray: 5 5; }
```

`OUTPUT_MODE: svg` saves the same card as a single file, `activity-log.svg`, and leaves your README alone. Put it where you want with `![Recent activity](activity-log.svg)`. GitHub does not allow links inside a picture, so the lines are not clickable there.

<details>
<summary>All style options</summary>

| Option | What it changes |
| --- | --- |
| `title` | The heading of the card |
| `background`, `border` | The card and its lines. `transparent` works too. |
| `text`, `muted` | The events and the repositories |
| `accent` | Highlights the newest event in this colour. Off until you set it. |
| `radius` | Roundness of the corners, 0 to 100 |
| `rotate` | Tilt in degrees, -2 to 2 |
| `dark` | Other colours for dark mode, for example `dark: { background: "#140c13" }` |

`SVG_CSS` can use `.card`, `.title`, `.row`, `.newest`, `.event`, `.repo`, `.rule` and `.tilt`. Pictures cannot load fonts or images from other websites, but embedded `data:` fonts work.

</details>

<details>
<summary>Draw your own card</summary>

Save an SVG in your repository and set `SVG_TEMPLATE` to its path. Draw it with a single entry and put that entry between two comments. `y` is where the entry starts and `height` is how tall it is. The action repeats it for every event and cuts the card there.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 130">
  {styles}
  <rect class="card" x="2" y="2" width="836" height="{height-4}" rx="20"/>
  <text class="title" x="30" y="48">{title}</text>
  <!--ROW y=70 height=44-->
  <text class="event" x="30" y="98">{event:40}</text>
  <text class="repo" x="810" y="98" text-anchor="end">{repo:30}</text>
  <!--/ROW-->
</svg>
```

- `{event}` is the event without its repository and `{description}` the text from your `EVENT_TEMPLATE`. `{index}` and all [placeholders](#make-it-yours) work too.
- `{event:40}` shortens the text to 40 characters.
- `{height}` is the height of the finished card. `{height-4}` and `{height+4}` work as well.
- `{styles}` adds the built-in look with your `SVG_STYLE` and `SVG_CSS`. Leave it out to start from nothing.
- `SVG_TEMPLATE_PHONE` is a second, narrow drawing for phones. Without it, phones show the normal one.

The [built-in card](examples/template.svg) is a template too, so you can copy it and start from there.

</details>

## Events

<details>
<summary>Everything that can show up</summary>

| Event | Activity |
| --- | --- |
| `PushEvent` | Commits |
| `PullRequestEvent` | Pull requests: `opened`, `edited`, `closed`, `merged`, `reopened`, `assigned`, `unassigned`, `review_requested`, `review_request_removed`, `labeled`, `unlabeled`, `synchronize` |
| `PullRequestReviewEvent`, `PullRequestReviewCommentEvent`, `PullRequestReviewThreadEvent` | Reviews and their comments |
| `IssuesEvent` | Issues: `opened`, `edited`, `closed`, `reopened`, `assigned`, `unassigned`, `labeled`, `unlabeled` |
| `IssueCommentEvent`, `CommitCommentEvent` | Comments |
| `StarEvent`, `WatchEvent` | Stars: `StarEvent` while you still star the repository, otherwise `WatchEvent` |
| `ForkEvent` | Forks |
| `ReleaseEvent` | Releases |
| `CreateEvent`, `DeleteEvent` | New and deleted branches, tags and repositories |
| `RepositoryEvent`, `PublicEvent` | Changes to a repository, or making it public |
| `GollumEvent` | Wiki pages |

</details>

## Private activity

Private entries are shown without the repository name, as `a private repository`. Two inputs hide more:

- `HIDE_DETAILS_ON_PRIVATE_REPOS: true` also hides branch and tag names.
- `HIDE_PRIVATE_REPO_ACTIVITY: true` leaves private activity out completely.

GitHub only returns your [300 most recent events](https://docs.github.com/en/rest/activity/events), and private ones count toward that. With `HIDE_PRIVATE_REPO_ACTIVITY`, the action reads only your public events, so private ones take up no space.

## Rate limits

When GitHub [limits requests](https://docs.github.com/rest/using-the-rest-api/rate-limits-for-the-rest-api), the action waits for as long as GitHub asks and tries again, up to four times. A run can take longer because of that.

## Self-hosted runners

The action runs on Node.js 24. GitHub's own runners have it. A self-hosted runner needs version 2.327.1 or newer.

## Contributing

Ideas, bug reports and pull requests are welcome. Start with the [contributing guidelines](./CONTRIBUTING.md). Need help? See the [support guide](./SUPPORT.md). Found a security problem? Follow the [security policy](./SECURITY.md).

Thanks to everyone who has helped ([what the emojis mean](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://leetcode.com/u/_theRJ_/"><img src="https://avatars.githubusercontent.com/u/97701228?v=4?s=100" width="100px;" alt="Rounak Joshi"/><br /><sub><b>Rounak Joshi</b></sub></a><br /><a href="https://github.com/TheDanniCraft/activity-log/commits?author=RounakJoshi09" title="Documentation">📖</a> <a href="https://github.com/TheDanniCraft/activity-log/commits?author=RounakJoshi09" title="Code">💻</a> <a href="https://github.com/TheDanniCraft/activity-log/commits?author=RounakJoshi09" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/gltched-usr"><img src="https://avatars.githubusercontent.com/u/126079750?v=4?s=100" width="100px;" alt="Glched"/><br /><sub><b>Glched</b></sub></a><br /><a href="https://github.com/TheDanniCraft/activity-log/issues?q=author%3Agltched-usr" title="Bug reports">🐛</a> <a href="https://github.com/TheDanniCraft/activity-log/commits?author=gltched-usr" title="Documentation">📖</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

**Read more:** [How to automate your GitHub README](https://thedannicraft.blog/how-to-automate-your-github-readme/). Wrote about Activity Log yourself? [Open an issue](https://github.com/TheDanniCraft/activity-log/issues/new) with the link.

[MIT](./LICENSE) · Made by [TheDanniCraft](https://github.com/TheDanniCraft)
