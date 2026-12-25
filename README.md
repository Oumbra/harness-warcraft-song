# harness-warcraft-song

Plays a Warcraft sound when a coding agent starts working, another one when it finishes, and adds a
`process-song` command that turns the sounds on or off. One installer for Windows and Linux.

## Install

Node.js 18 or later is required, available in the `PATH`.

| System | Command |
| --- | --- |
| Windows | `install.cmd` (double-clicking works) |
| Linux | `./install.sh` |

The installer detects the harnesses on the machine and asks which ones to equip. Restart any open session
afterwards. Running it again updates the installation without creating duplicates.

| Option | Effect |
| --- | --- |
| `--all` | Equip every detected harness without asking |
| `--harness claude,codex` | Equip these harnesses, even if they are not detected |
| `--list` | List the harnesses and how each one was detected |
| `--help` | Show the help |

Harness names: `claude`, `pi`, `opencode`, `codex`, `copilot`, `qwen`, `goose`, `crush`, `aider`.
The installer's messages are in French.

For each harness you equip, the installer also replaces the first version of this system (`~/.sons-harnais`), so
sounds never play twice. The `~/.sons-harnais` folder itself is left in place.

## Uninstall

| System | Command |
| --- | --- |
| Windows | `uninstall.cmd` (double-clicking works) |
| Linux | `./uninstall.sh` |

It lists the equipped harnesses and asks which ones to clean. Options: `--all` (everything, without asking),
`--harness claude,codex`, `--list` (show what would be removed, change nothing), `--help`.

Only what the installer added is removed. The installer records every change in
`~/.harness-warcraft-song/installation.json`, and the uninstaller works from that record alone:

- Files it created are deleted, unless you modified them since: those are reported and kept.
- In your own configuration files, only the added hooks or lines are removed. Changes you made after the
  installation are kept. A configuration file the installer created is deleted if nothing else is left in it.
- Folders it created are deleted only if they are empty. Sounds you added yourself are kept.
- The backups it made (`*.avant-harness-warcraft-song`) are deleted.
- The player and its sounds are removed with the last harness.

It does not restore the first version of the system (`~/.sons-harnais`) that the installer replaced. Entries a
harness writes by itself, such as the plugin list Goose keeps in `config.yaml`, are not touched.

## Supported harnesses

| Harness | Start sound | End sound | Turn on or off |
| --- | --- | --- | --- |
| Claude Code | yes | yes | `/process-song` |
| Pi | yes | yes | `/process-song`, no model call |
| OpenCode | yes | yes | `/process-song` |
| Codex CLI | yes | yes | `$process-song`, no model call |
| Copilot CLI | yes | yes | `/process-song`, run by the model |
| Qwen Code | yes | yes | `/process-song`, asks for confirmation |
| Goose | yes | yes | `/process-song`, run by the model |
| Crush | yes | yes | `ctrl+p`, then `user:process-song`, run by the model |
| Aider | **no** | yes | `!node "<home>/.harness-warcraft-song/song.mjs" toggle --harness aider` |

- **Codex** ignores hooks until you approve them: open `/hooks` on first launch and approve both.
- **Aider** has no hook for submitted messages and no custom commands.
- The switch applies to the current harness only.
- `/process-song status` shows whether sounds are on or off in the current harness, without changing anything
  (`$process-song status` in Codex). In Crush, ask for `status` in the message. In Aider, add ` status` at the end of
  the line.

Outside a harness: `node ~/.harness-warcraft-song/song.mjs toggle|on|off|test` (`test` plays one sound of each kind).
These act on every harness; add `--harness pi` to target one.

## Sounds

A file is picked at random from `sons/start-*.wav` at the start and from `sons/end-*.wav` at the end. To add one,
put a PCM WAV file in `sons/`, then run the installer again:

```sh
ffmpeg -i sound.mp3 -acodec pcm_s16le -ar 44100 sons/start-name.wav
```

To remove one, also delete it from `~/.harness-warcraft-song/sons/`.

Windows plays sounds with `System.Media.SoundPlayer`. Linux uses the first of `pw-play`, `paplay`, `aplay`,
`ffplay` and `mpv` that works.

The sounds come from Warcraft and belong to Blizzard Entertainment. This is an unofficial, non-commercial fan
project, not affiliated with or endorsed by Blizzard. The files will be removed at the rights holder's request.

## How it works

- `install.mjs`, `uninstall.mjs`: options and prompts. The `.sh` and `.cmd` files only launch them.
- `src/harnais.mjs`: one block per harness (detection, installation). Add new harnesses here; removal needs no
  extra code.
- `src/registre.mjs`: the installation record, and the removal based on it.
- `src/saisie.mjs`: the selection prompt shared by both scripts.
- `src/fichiers.mjs`: configuration file edits. The original is copied to `*.avant-harness-warcraft-song` before
  the first change. A file in an unexpected format is reported and left untouched.
- `src/song.mjs`: copied to `~/.harness-warcraft-song` and called by every harness. A file named
  `desactive` next to it turns every harness off, `desactive-<name>` turns one off.
- `src/pi.ts`, `src/opencode.js`: extensions for the harnesses that have no command-line hooks.

## Test status

Run the automated tests with `node --test`. They use a temporary home folder, need no harness and play no sound.
On 2026-12-25, all 12 passed on Windows 11 and on Ubuntu 22.04 (WSL).

Before the per-harness switch was added, the integrations were also checked on Windows with the real CLIs, a throwaway home folder and a mock model:

| Harness | Sounds triggered | `process-song` |
| --- | --- | --- |
| Claude Code | yes | works |
| Pi | yes | works |
| OpenCode | yes | works |
| Codex CLI | yes | works |
| Qwen Code | yes | works (non-interactive mode, confirmations skipped) |
| Goose | yes | instruction reaches the model; execution not tested |
| Copilot CLI | yes | not tested in the interactive interface |
| Crush | yes | not tested |
| Aider | yes (end only) | not tested |

Not tested yet:

- Uninstalling with the real CLIs: covered by the automated tests only.
- Audible playback on Linux: the WSL instance used had no audio server.
- The harnesses themselves running on Linux.

## License

The code is released under the [MIT License](LICENSE). The license does not cover the sound files in `sons/`, which
belong to Blizzard Entertainment.
