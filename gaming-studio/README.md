# JL Gaming Studio — Phase 1

An isolated game-library service for the JL MediaVision ecosystem. MediaVision remains the entertainment interface; RomM is the separate game catalogue and browser-play service. Native emulators and remote game streaming are subsequent integrations.

## Host installation (WSL2)

Run from this directory within the WSL distribution, not PowerShell:

```sh
bash setup.sh --preflight
```

Review free Windows and Linux filesystem space, existing Docker services, and port availability before explicitly running:

```sh
bash setup.sh --start
```

Do not proceed if the Windows system drive is critically full; a WSL virtual disk can grow on C: even when Linux reports plentiful space. The default library is on D: at /mnt/d/JL-Gaming-Studio, and the database/config/saves remain in Docker-managed Linux volumes. The game library is mounted read-only to protect its contents; copy your own legitimately obtained games and firmware into roms/<platform> and bios/<platform> using the host. RomM's upload/delete/conversion functions cannot modify this mount.

Initial startup requires at least 20 GiB free on mounted C: and 2 GiB available WSL memory. The preview stack has conservative memory/CPU caps; defer large scans until resources are increased. Only loopback port 3110 is published. No changes to Caddy, PROVEN, existing MediaVision deployment, Windows boot disk or WSL configuration are made. Complete local RomM admin setup before configuring a trusted private-network connection for MediaVision. Do not expose the setup wizard publicly. Use RomM's own login initially; don't share administrative credentials with the client. Add metadata provider credentials locally per RomM documentation if needed. Keep .env outside Git.

## Integration milestones

- Catalogue: RomM authenticated library, platform metadata, artwork and supported browser playback through its integrated player.
- MediaVision preview: set `VITE_JL_GAMING_URL` at MediaVision build time to the private HTTPS RomM origin (or localhost HTTP for single-host development). A Gaming Studio link appears in the standard sidebar only for an active non-kid profile when parental lock is inactive. It opens RomM separately using the existing app opener. It is not single sign-on, embedded gameplay, or Shield integration.
- MediaVision next: add an opt-in Gaming Hub to existing navigation and use a versioned catalogue adapter, with per-profile authorization and existing child-profile protections. No credentials in Vite bundles.
- Native play: Windows emulators and private Sunshine/Moonlight session handoff; a future ZBook can be a separate compute node. No arbitrary shell command endpoint.
- Acceptance: import a test game, verify library and playback, test Shield controller and return path, verify existing MediaVision playback/PROVEN are unchanged.

Stop only this project using `docker compose stop`. Never run a global Docker prune or `down -v` as a rollback.

References: https://docs.romm.app/5.4.0/getting-started/quick-start/ and https://docs.romm.app/5.4.0/getting-started/folder-structure/
