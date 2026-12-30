<p align="center">
  <img src="docs/images/logo.svg" width="160" alt="deskisle logo. A wrench growing into a palm tree on a small island.">
</p>

<h1 align="center">deskisle</h1>

<p align="center"><em>A Dynamic Island for Windows that keeps an eye on your Claude Code sessions.</em></p>

<p align="center">
  <a href="https://github.com/EthanPiong/deskisle/actions/workflows/check.yml"><img src="https://github.com/EthanPiong/deskisle/actions/workflows/check.yml/badge.svg" alt="Build and test status"></a>
  <img src="https://img.shields.io/badge/Windows-11-111111?style=flat-square" alt="Windows 11">
  <img src="https://img.shields.io/badge/Zebar-3.3.1-111111?style=flat-square" alt="Zebar 3.3.1">
  <img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license">
</p>

<p align="center">
  <img src="docs/images/demo.png" width="100%" alt="Animated demo of the bar and its panels">
</p>

<p align="center"><sub>All accounts, projects, containers, ports and devices in these pictures are made up.</sub></p>

<p align="center">
  <a href="#highlights">Highlights</a> &middot;
  <a href="#install">Install</a> &middot;
  <a href="#what-it-reads-on-your-pc">Privacy</a> &middot;
  <a href="#limits">Limits</a>
</p>

---

## Why I built it

I spend most of my day on my PC writing code. I often have several Claude Code sessions, containers and dev servers running together and I kept switching windows to check on them. I wanted one small bar that tells me what needs me and that I also like looking at.

## Highlights

Many top bars show the clock and the battery. This one is made for a developer who runs several things at once.

| What you get | Why it helps |
|---|---|
| **Allow or deny from the bar** | Answer a Claude Code permission request without going to its terminal. |
| **Claude Code sessions in one list** | You see which one is waiting for you and jump to its terminal tab. |
| **Claude Code account switching** | Usage of every account is visible. It can change account by itself near a limit. |
| **Docker problems that find you** | A notice names the broken container. Its project is marked in red. |
| **Ports with names** | A port shows the container or program behind it. |
| **Device battery** | Rings for wireless devices, including the Machenike M721 on 2.4 GHz. |

## Claude Code sessions

**Stop checking every terminal.** Each session is marked as waiting for approval, asking a question, stopped at the usage limit, finished or working. Click one to jump to its Windows Terminal tab.

<p align="center">
  <img src="docs/images/sessions.png" width="100%" alt="Session list with one session waiting for approval, one finished and one working">
</p>

A notice with an `Open` button appears when a session needs you.

<p align="center">
  <img src="docs/images/notice.png" width="100%" alt="Notice saying a session has finished. It has an Open button.">
</p>

### Allow or deny

Turn on `Approve here` in the Claude Code settings on the bar. A request then shows the tool, the folder and the full command. You can still answer in the terminal. It is off until you turn it on.

<p align="center">
  <img src="docs/images/approve.png" width="100%" alt="A request to run a command, with Deny and Allow buttons">
</p>

`Allow` is hidden when the request is too long to show in full or holds invisible characters. There is no "always allow".

## Claude Code accounts

**Keep working when one account runs out.** Switch in one click and see the 5 hour and 7 day usage of each. Drag the cards to set which account is used first. This part needs [claude-swap](https://github.com/realiti4/claude-swap).

<p align="center">
  <img src="docs/images/accounts.png" width="100%" alt="Two accounts with their usage bars and reset times">
</p>

## Docker

Containers are grouped by Compose project. A project with an unhealthy, restarting or crashed container is marked in red.

<p align="center">
  <img src="docs/images/containers.png" width="100%" alt="Docker projects, one of them marked with a problem">
</p>

## Ports

Search by name or number. `LAN` means the port is reachable from the network.

<p align="center">
  <img src="docs/images/ports.png" width="100%" alt="Ports in use with the program or container behind each one">
</p>

## Date and meetings

Click the clock to see the month and your next meetings. To get meetings, copy the secret iCal address of your calendar (Google Calendar has one in the settings of each calendar). Save it as the only line of `%LOCALAPPDATA%\deskisle\calendar.txt`. Treat that address like a password.

<p align="center">
  <img src="docs/images/calendar.png" width="100%" alt="A month view with two coming meetings">
</p>

## More

The `More` button opens four small tools.

<p align="center">
  <img src="docs/images/more.png" width="100%" alt="The More list with four tools">
</p>

- **To-do** holds a checklist and one note.
- **GitHub** lists your unread notifications. Click one to open it.
- **File shelf** keeps files within reach. Drop a file on the bar or add what you copied in Explorer. Drag it out later or click it to copy.
- **Site monitor** checks your addresses every minute. It tells you when one fails twice in a row and when it comes back.

<p align="center">
  <img src="docs/images/todo.png" width="100%" alt="A to-do list with a notes box">
</p>

<p align="center">
  <img src="docs/images/monitor.png" width="100%" alt="Two watched addresses and their state">
</p>
<p align="center">
  <img src="docs/images/github.png" width="100%" alt="Two unread GitHub notifications">
</p>

For GitHub, create a [classic token](https://github.com/settings/tokens) with only the `notifications` scope. Then store it yourself. The command asks for the token.

```powershell
cmdkey /generic:deskisle:github /user:github /pass
```

## Also on the bar

<p align="center">
  <img src="docs/images/bar.png" width="100%" alt="The bar with its buttons, system readings, clock, device rings and battery">
</p>

- CPU, memory, network speed, clock and battery
- A mark that names the program using your microphone or camera
- Music controls while something is playing
- Timer with preset and custom minutes
- Low battery warning for wireless devices below 25%
- Browser notifications. Right-click the bar to allow or block each site.

The bar stays on screen while you look at the desktop. When an app is open it hides until you point at the top middle of the screen.

## Requirements

- Windows 11
- [Zebar](https://github.com/glzr-io/zebar/releases) 3.3.1
- [Node.js](https://nodejs.org) 26

The build also uses the C# compiler of .NET Framework 4, which is part of Windows.

Optional:

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) for the Docker panel
- [claude-swap](https://github.com/realiti4/claude-swap) for the accounts tab (`uv tool install claude-swap`)
- [Claude Code](https://claude.com/claude-code) for the sessions tab

## Install

```powershell
git clone https://github.com/EthanPiong/deskisle.git
cd deskisle
npm install
npm run deploy
zebar startup
```

`npm run deploy` builds the widget and copies it to `~/.glzr/zebar/deskisle`. The widget is named `deskisle` inside Zebar. If you already have a Zebar `settings.json`, it is left as it is. Turn the widget on from the Zebar tray icon.

Docker and claude-swap are detected during the build. If you install one later, run `npm run deploy` again.

To get the session list and `Approve here`, add the Claude Code hooks:

```powershell
npm run hooks
```

This edits `~/.claude/settings.json` and saves a copy of the old file as `settings.json.bak-topbar`. To take the hooks out again, run `npm run hooks -- remove`.

## What it reads on your PC

- Window positions, to know when the desktop is showing
- Browser notifications, from the Windows notification database. It is opened read-only.
- Listening ports and the names of the programs that own them
- Battery levels of wireless devices
- From Claude Code hooks: the event, the folder, the session id and process id, the window and the tab title. Conversation text is not read.
- With `Approve here` on, the tool name and its input. They are written to a file in `%LOCALAPPDATA%\deskisle` while the request waits and deleted afterwards.
- Which programs are using the microphone or camera. No sound or picture is read.

## What it sends

- A request to your calendar address and to each address you monitor
- A request to `api.github.com` with your token, if you stored one

Tasks, the note and file paths stay on your PC.

## Limits

- If you answer "No" in the terminal, the request can stay on the bar until your next prompt or the end of the turn.
- `npm run deploy` fails while a request is waiting for an answer.
- The camera mark has not been tried with a real camera. The GitHub list has not been tried with a real token.
- Some rare repeat rules of calendars are not read. Those meetings are left out.
- Auto switch has been checked with a dry run of claude-swap. It has not yet been seen switching at a real usage limit.
- `Continue without asking` turns on a claude-swap setting. It has not yet been seen carrying a session across a real limit.
- Shows on the primary screen only.
- Tested on one PC at 1920×1080 with 125% scaling.
- Jumping to a session picks the tab by its title, so two tabs with the same title can be mixed up.
- Device battery shows what Windows reports. The one extra case is the Machenike M721 mouse on its 2.4 GHz receiver.

## Development

```powershell
npm test
npm run typecheck
npm run build
npm run screenshots
```

`npm run screenshots` redraws the pictures in this file with made-up data. It needs Microsoft Edge.

## License

[MIT](LICENSE). Icons come from other projects. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

This project is not made or endorsed by Anthropic or Docker.
