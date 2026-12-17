"""Export the 12-second animation using the same canvas as the web player."""
import argparse, base64, os, subprocess, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

os.chdir(Path(__file__).resolve().parent)
parser=argparse.ArgumentParser()
parser.add_argument('--code', action='store_true')
parser.add_argument('--preview', action='store_true', help='Render one second for a quick test')
args=parser.parse_args()
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
name='afterglow'+('-code' if args.code else '')+('-preview' if args.preview else '')+'.mp4'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH'))
    page=browser.new_page()
    page.on('pageerror',lambda e: print(e))
    page.goto(f'http://127.0.0.1:{server.server_port}/?export'+('&code' if args.code else ''))
    page.wait_for_function('window.ready')
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','image2pipe','-framerate','30',
         '-vcodec','mjpeg','-i','-','-i','public/love.mp3','-shortest','-c:v','libx264',
         '-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',name]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as encoder:
        for i in range(30 if args.preview else 360):
            data=page.evaluate("f=>{renderFrame(f);return document.querySelector('canvas').toDataURL('image/jpeg',.965).split(',')[1]}",i)
            encoder.stdin.write(base64.b64decode(data))
    if encoder.returncode: raise RuntimeError('Video encoding failed')
    browser.close()
server.shutdown()
print(name)
