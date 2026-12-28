"""Start the bundled Mimic build on loopback only. Requires Python 3.10+."""
import errno
from http.server import ThreadingHTTPServer
from pathlib import Path
import runpy
import webbrowser


def main():
    root = Path(__file__).resolve().parent
    if not (root / 'server.py').is_file() or not (root / 'dist' / 'index.html').is_file():
        raise SystemExit('Missing server.py or dist/index.html. Extract the full Quick Test ZIP first.')
    # A portable Python may search ComfyUI before the script directory.
    handler = runpy.run_path(str(root / 'server.py'), run_name='_mimic_http')['Handler']
    try:
        server = ThreadingHTTPServer(('127.0.0.1', 3000), handler)
    except OSError as exc:
        if exc.errno != errno.EADDRINUSE and getattr(exc, 'winerror', None) != 10048:
            raise
        server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    with server:
        url = f'http://127.0.0.1:{server.server_port}/'
        print(f'Mimic: {url}  (Ctrl+C to quit)', flush=True)
        try:
            webbrowser.open(url)
        except Exception as exc:
            print(f'Open the address above manually. Browser error: {exc}')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
