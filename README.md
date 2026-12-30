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
  <a href="#file-shelf">File shelf</a> &middot;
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
| **File shelf that fills itself** | Copy files in different folders. Drag them all out in one go. |
| **Camera and microphone alerts** | You see which program turned them on. |
| **Docker problems that find you** | A notice names the broken container. Its project is marked in red. |
| **Ports with names** | A port shows the container or program behind it. |
| **Site monitor** | A notice tells you when one of your sites stops answering. |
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

## Camera and microphone

When a program starts using your camera or microphone, the island shows a green or orange icon and names the program. It stays for 10 seconds or until you close it. A small mark stays on the bar while the device is in use.

<p align="center">
  <img src="docs/images/camera.png" width="100%" alt="Notice with a green icon saying the camera is on">
</p>

<p align="center">
  <img src="docs/images/microphone.png" width="100%" alt="Notice with an orange icon saying the microphone is on">
</p>

## File shelf

**Gather first, drop once.** Press `Ctrl+C` on files in Explorer and they are added to the shelf. A notice shows the name, the type and how many are saved. You can undo it. Cut files are left alone.

<p align="center">
  <img src="docs/images/collected.png" width="100%" alt="Notice showing the name and type of an added file, how many are saved and an Undo button">
</p>

Give the shelf its own button on the bar. Then hold that button and drag to drop everything at once. Each file is copied and the original stays. Click the button to see the list. The gear turns collecting off or keeps the files after a drop. The bin clears the shelf.

<p align="center">
  <img src="docs/images/shelf.png" width="100%" alt="The file shelf with two files">
</p>

## Site monitor

Up to 10 addresses are checked every minute. Add, edit or remove them in the list. An icon shows whether each one is up, being retried or down. The ones that need a look come first. A notice appears when one fails twice in a row and when it comes back. Checks only run while your PC is on.

<p align="center">
  <img src="docs/images/monitor.png" width="100%" alt="Watched addresses, one of them being edited">
</p>

## Choose what sits on the bar

Right-click the bar to give a tool its own button. The bar holds up to five. The others are listed under `More`. A running timer, a waiting request or a problem still shows on the bar.

<p align="center">
  <img src="docs/images/settings.png" width="100%" alt="A list of tools with a switch for each">
</p>

<p align="center">
  <img src="docs/images/more.png" width="100%" alt="The More list with the tools that are not on the bar">
</p>

## Also on the bar

<p align="center">
  <img src="docs/images/bar.png" width="100%" alt="The bar with its buttons, system readings, clock, device rings and battery">
</p>

- CPU, memory, network speed, clock and battery
- A mark for as long as the microphone or camera is in use
- Music controls while something is playing
- Timer with preset and custom minutes
- Low battery warning for wireless devices below 25%
- Browser notifications. Allow or block each site under `Site notifications`.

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

- The paths of files you copy in Explorer, for the file shelf
- Window positions, to know when the desktop is showing
- Browser notifications, from the Windows notification database. It is opened read-only.
- Listening ports and the names of the programs that own them
- Battery levels of wireless devices
- From Claude Code hooks: the event, the folder, the session id and process id, the window and the tab title. Conversation text is not read.
- With `Approve here` on, the tool name and its input. They are written to a file in `%LOCALAPPDATA%\deskisle` while the request waits and deleted afterwards.
- Which programs are using the microphone or camera. No sound or picture is read.

## What it sends

- A request to each address you monitor

File paths stay on your PC. The files are never read or uploaded.

## Limits

- If you answer "No" in the terminal, the request can stay on the bar until your next prompt or the end of the turn.
- `npm run deploy` fails while a request is waiting for an answer.
- Auto switch has been checked with a dry run of claude-swap. It has not yet been seen switching at a real usage limit.
- `Continue without asking` turns on a claude-swap setting. It has not yet been seen carrying a session across a real limit.
- Holding the shelf button works only when the shelf is on the bar.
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
