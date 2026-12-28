"""Serve only the production build and one bounded, same-origin inference route."""
import argparse, os, subprocess, sys, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT=Path(__file__).resolve().parent
LOCK=threading.Lock()
SIZE=252*252*3

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT/'dist'),**kwargs)

    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy','same-origin')
        self.send_header('Cross-Origin-Embedder-Policy','require-corp')
        super().end_headers()

    def do_POST(self):
        if self.path!='/api/gmr':
            return self.send_error(404)
        if (self.headers.get('Content-Type')!='application/octet-stream'
            or self.headers.get('X-Mimic')!='gmr-v4'
            or self.headers.get('Sec-Fetch-Site','same-origin')!='same-origin'):
            return self.send_error(403)
        try:
            n=int(self.headers.get('Content-Length','0'))
        except ValueError:
            return self.send_error(400)
        if n%SIZE or not SIZE<=n<=5*SIZE:
            return self.send_error(400)
        if not LOCK.acquire(blocking=False):
            return self.send_error(429)
        try:
            self.connection.settimeout(40)
            data=self.rfile.read(n)
            if len(data)!=n:
                return self.send_error(400)
            result=subprocess.run([sys.executable,'gmr_worker.py'],cwd=ROOT,
                input=data,stdout=subprocess.PIPE,timeout=100,
                env={**os.environ,'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'2'})
            if result.returncode or len(result.stdout)!=(32891*3+6)*2*(n//SIZE):
                return self.send_error(503)
            self.send_response(200)
            self.send_header('Content-Type','application/octet-stream')
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(result.stdout)))
            self.end_headers()
            self.wfile.write(result.stdout)
        except subprocess.TimeoutExpired:
            self.send_error(504)
        finally:
            LOCK.release()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--bind',default='127.0.0.1')
    parser.add_argument('--port',type=int,default=3000)
    args=parser.parse_args()
    ThreadingHTTPServer((args.bind,args.port),Handler).serve_forever()
