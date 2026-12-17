# Afterglow · Already Looking at Me

![The portrait opens in gold, turns rose and ends with a heart](public/preview.jpg)

A glance across a room, drawn with 96 columns of text. The portrait blinks and turns rose as the two glances meet. A heart forms above a handwritten *I love you.*

## Watch it

From the repository root, open a terminal in VS Code and run the following with Python 3.

```sh
cd afterglow
python -m http.server 5173 --bind 127.0.0.1
```

On Windows you can use `py` in place of `python`. On macOS and Linux you can use `python3`. Keep the terminal open. Serving the files locally allows the canvas to read the portrait.

| Open in a browser | View |
| --- | --- |
| [Reel](http://127.0.0.1:5173/?reel) | Loop the love note and tap Sound on to hear the instrumental |
| [Reel with code](http://127.0.0.1:5173/?reel&code) | Watch selected code excerpts appear below the portrait |
| [Studio](http://127.0.0.1:5173/studio.html) | Try another photo, set eye positions, change colours and save a PNG |

Tap the reel to pause or resume. It starts paused if your device requests reduced motion. Studio photo selections stay in the browser and do not replace the published portrait.

## Make it personal

| To change | Edit |
| --- | --- |
| Opening lines and sign-off | [src/message.js](src/message.js). Keep all seven strings in order. |
| Portrait | Replace [public/portrait.jpg](public/portrait.jpg) with a vertical JPEG. |
| Blink location | Adjust the left and right coordinates in FACE in [src/reel.js](src/reel.js) and [studio.html](studio.html). Divide each eye’s pixel coordinates by the image width and height respectively. |
| Camera moves, colours and timing | [src/reel.js](src/reel.js), inside renderFrame and cues |
| Code excerpts | [src/player.js](src/player.js), inside snippets |
| Music | Replace public/love.mp3 with a 12-second loop. To regenerate the score, install numpy and scipy, run `python score.py`, then use `ffmpeg -i public/love.wav -b:a 160k public/love.mp3` to convert it. |

Refresh the browser after saving changes. Check that short messages fit in the final reveal. Only publish photos you have permission to share. Files committed to a public repository are downloadable.

## Export a vertical MP4

From the afterglow folder, run these commands once to install the optional renderer.

```sh
python -m pip install playwright imageio-ffmpeg
python -m playwright install chromium
```

Then choose an export. The script starts its own local server. Running a command again replaces that output file.

```sh
python render.py --preview
python render.py
python render.py --code
```

The first command creates a one-second test. The others produce afterglow.mp4 and afterglow-code.mp4 at 1080 × 1920, 30 fps, with audio.

## Publish

For a collection on GitHub, keep this folder under the repository root. To serve the demo with GitHub Pages, use the main branch and the root directory as the publishing source. The root page lists the Curly Codes projects. Add `?reel&code` to the afterglow/ URL for the code view.

## Credits

The project layout was inspired by [Her Garden](https://github.com/Argupta99/creative-code-reels/tree/main/her-garden). The ASCII renderer was adapted from the supplied 58-column portrait demo. The original portrait and demo have no separate redistribution licence included here. Playfair Display and Caveat are bundled with their [font licences](public/fonts/).
