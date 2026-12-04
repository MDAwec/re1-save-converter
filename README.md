# Resident Evil 1 Save Converter

[Open the live converter](https://mdawec.github.io/re1-save-converter/)

Open `docs/index.html` in a browser to convert saves locally. The converter detects the input format from the file contents and selects the corresponding direction. A PS1 card lists each matching save separately. PC saves can be exported as a new raw memory card or an individual MCS file for an existing card.

## Compatibility

- **PlayStation** uses the US Resident Evil Director’s Cut save ID `BASLUS-00551`. The inputs are raw 128 KiB cards and single-block MCS files.
- **Classic PC** writes the 2,690-byte layout with the timestamped filename pattern from the supplied PC save. This target handles Standard saves and translates the lockpick ID. Files that carry incompatible inventory items are rejected.
- **PC decompilation in Director’s Cut mode** writes the same layout under `savedatN.dat` and retains Director’s Cut item IDs and difficulty. PC input also accepts the 2,694-byte layout with the decompilation’s optional timestamp.
- The converter copies progress and the room music table and supplies platform-specific file metadata. PC keyboard and gamepad bindings use defaults on output.

The included checks compare each exported MCS with its memory-card entry, exercise both directions with the supplied samples, and check error handling. Run `node tests/samples.cjs` with the supplied `RE1 Saves` directory alongside this project. The samples and converted files are kept outside the web root. The checks verify file structure and preserved state. Loading the resulting files in game still needs verification.

## GitHub Pages

Publish this repository from the `main` branch and select `/docs` in **Settings → Pages → Deploy from a branch**. The site has no build step or runtime dependencies. [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

## Format references

- [Director’s Cut memory card save routines](https://github.com/ThePerfectVale/Resident-Evil-Directors-Cut-Dualshock-Decompilation/blob/main/dualshock/src/main/memcard.c)
- [Resident Evil PC save reader and writer](https://github.com/ecruells/resident-evil-pc-decomp/blob/main/src/game/SaveLoadScreen.cpp)
- [PC Director’s Cut mode and item differences](https://github.com/ecruells/resident-evil-pc-decomp/blob/main/docs/DC_PORT.md)
- [Classic REbirth typewriter screen and save folder](https://classicrebirth.com/index.php/re1cb-changelog/)
