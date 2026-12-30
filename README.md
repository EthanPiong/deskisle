# deskisle

A Dynamic Island style top bar for Windows, built on [Zebar](https://github.com/glzr-io/zebar).

The bar stays on screen while you look at the desktop. When an app is open it hides until you point at the top middle of the screen.

![Animated demo of the bar and its panels](docs/images/demo.png)

All accounts, projects, containers, ports and devices in these pictures are made up.

![The bar](docs/images/bar.png)

## Features

### Claude Code sessions

See every Claude Code session in one list. Each one is marked as waiting for approval, asking a question, stopped at the usage limit, finished or working. Click a session to jump to its Windows Terminal tab. A notice with an `Open` button appears when a session needs you.

![Session list](docs/images/sessions.png)

![Finished notice](docs/images/notice.png)

### Claude Code accounts

Switch accounts in one click and see the 5 hour and 7 day usage of each. Auto switch changes account when you get close to a limit. Drag the cards to set which account is used first. This part needs [claude-swap](https://github.com/realiti4/claude-swap).

![Account list](docs/images/accounts.png)

### Docker

Containers are grouped by Compose project. A project with an unhealthy, restarting or crashed container is marked in red and you get a notice.

![Docker projects](docs/images/containers.png)

### Ports

Lists the ports in use and the program or container behind each one. You can search by name or number. `LAN` means the port is reachable from the network.

![Port list](docs/images/ports.png)

### Also on the bar

- CPU, memory, network speed, clock and battery
- Music controls while something is playing
- Timer with preset and custom minutes
- Battery rings for wireless devices. You get a warning below 25%.
- Browser notifications. Right-click the bar to allow or block each site.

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

`npm run deploy` builds the widget and copies it to `~/.glzr/zebar/my-topbar`. The widget is named `my-topbar` inside Zebar. If you already have a Zebar `settings.json`, it is left as it is. Turn the widget on from the Zebar tray icon.

Docker and claude-swap are detected during the build. If you install one later, run `npm run deploy` again.

To get the session list, add the Claude Code hooks:

```powershell
npm run hooks
```

This edits `~/.claude/settings.json` and saves a copy of the old file as `settings.json.bak-topbar`. To take the hooks out again, run `npm run hooks -- remove`.

## What it reads on your PC

- Window positions, to know when the desktop is showing
- Browser notifications, from the Windows notification database. It is opened read-only.
- Listening ports and the names of the programs that own them
- Battery levels of wireless devices
- From Claude Code hooks: the event, the folder name, the session id and process id, the window and the tab title. Conversation text is not read.

## Limits

- Shows on the primary screen only.
- Tested on one PC at 1920×1080 with 125% scaling.
- Jumping to a session picks the tab by its title, so two tabs with the same title can be mixed up.
- Device battery shows what Windows reports. The one extra case is the Machenike M721 mouse on its 2.4 GHz receiver.

## Development

```powershell
npm test
npm run typecheck
npm run build
```

## License

[MIT](LICENSE). Icons come from other projects. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

This project is not made or endorsed by Anthropic or Docker.
