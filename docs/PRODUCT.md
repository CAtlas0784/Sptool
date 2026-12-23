# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One player who runs a private server of Silver Palace on their own PC. SPtool sits open on a second monitor, full screen, while the game runs on the main one. They glance over, change something about their characters or grant items, and look back at the game to see it land.

## Product Purpose

Grant items and edit characters, gear, teams and account values on that private server. Success is a change that is right the first time, reaches the intended player, and is visible in game.

## Positioning

Every change states whether it was saved and whether the running game was told about it, and an interrupted grant can be retried without granting twice.

## Operating Context

- Silver Palace is a detective game. The player is an investigator; characters are colleagues and suspects around cases, clues and evidence.
- The loop is short and repeated: look at a character, change or grant, check in game, come back.
- One player is selected at a time, and every change goes to that player.

## Capabilities and Constraints

- Pages: items and cart, inventory, characters, gear, teams, account, profile import/export, GM console. The PS lists what it supports and the rest stays hidden.
- Today the PS supports players, inventory, grants (one item, `11201002`) and a read-only catalog of 3,171 items and 114 monsters. Characters, gear, teams, account, profile and console work only against mock data.
- React, TypeScript, CSS Modules. Thai is the default language, English the alternative.
- Never show success before the server confirms. Never invent an ID, a name or a limit.
- A grant always shows the recipient next to its button.
- Usable at 360 px and by keyboard. Status is never colour alone.

## Brand Commitments

- The name is SPtool. The logo and interface icons are drawn for this project, not taken from the game.
- The design must come from detective work, in how it is organised and used and not only as decoration.
- The user's characters are the first thing seen on opening.
- It must not look like GaC-srtool: no left menu, centre grid and right panel.
- Two looks were rejected: a navy card dashboard, and a dark green cabinet with silver paper.

## Evidence on Hand

- Local images outside the repository, `E:\Archive\SPTool-images`: 3,022 item icons, 31 character heads, 114 monster icons, and `catalog.json` with Thai and English names.
- Game art stays out of the repository.

## Product Principles

- The character is the subject; items and numbers are things that happen to them.
- What is about to be sent is always distinguishable from what is already true.
- The common change takes seconds.
- Unknown is said plainly, never guessed.
