# detour extension (optional)

One click in the toolbar opens a random page from the current stack, without visiting the site first.

## Load it

Chrome / Edge:
1. `chrome://extensions`
2. Turn on **Developer mode**
3. **Load unpacked** and pick this `extension/` folder

Firefox:
1. `about:debugging#/runtime/this-firefox`
2. **Load Temporary Add-on** and pick `extension/manifest.json`

## How it works

The popup is one link to `https://rakderap-hash.github.io/stumbleuponnew/?go`. That page boots the stack, picks the next unseen page, and redirects to it. No permissions, no background script, no network calls of its own.

Taste lives in `localStorage` on the site's own origin, so the extension never touches it.
