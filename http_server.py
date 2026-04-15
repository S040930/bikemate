import http.server
import socketserver
import json
import os
import secrets

# 简单的服务器端配置和登录验证
PORT = 8080
LOGIN_EMAIL = os.getenv('BIKEMATE_LOGIN_EMAIL', 'user@example.com')
LOGIN_PHONE = os.getenv('BIKEMATE_LOGIN_PHONE', '13800138000')
LOGIN_PASSWORD = os.getenv('BIKEMATE_LOGIN_PASSWORD', 'ChangeMe123!')
AMAP_API_KEY = os.getenv('AMAP_API_KEY', '')


class BikeRequestHandler(http.server.SimpleHTTPRequestHandler):
    def _send_json(self, payload, status=200):
        encoded = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(encoded)))
        origin = self.headers.get('Origin')
        if origin:
            self.send_header('Access-Control-Allow-Origin', origin)
        self.end_headers()
        self.wfile.write(encoded)

    def do_OPTIONS(self):
        print(f"[OPTIONS] Request path: {self.path}")
        if self.path.startswith('/api/'):
            print(f"[OPTIONS] Handling CORS preflight for API")
            self.send_response(204)
            origin = self.headers.get('Origin')
            if origin:
                self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
            self.end_headers()
        else:
            super().do_OPTIONS()

    def do_POST(self):
        if self.path == '/api/login':
            print(f"[LOGIN] Received login request")
            content_length = int(self.headers.get('Content-Length', 0))
            print(f"[LOGIN] Content-Length: {content_length}")
            raw_body = self.rfile.read(content_length) if content_length else b''
            print(f"[LOGIN] Raw body: {raw_body}")
            try:
                data = json.loads(raw_body.decode('utf-8'))
                print(f"[LOGIN] Parsed data: {data}")
            except json.JSONDecodeError as e:
                print(f"[LOGIN] JSON decode error: {e}")
                self._send_json({'message': 'Invalid JSON request'}, status=400)
                return

            # Support both email and phone number
            account = data.get('account', '')
            email = data.get('email', '')
            phone = data.get('phone', '')
            password = data.get('password', '')
            
            print(f"[LOGIN] Account: {account}, Email: {email}, Phone: {phone}, Password length: {len(password)}")
            print(f"[LOGIN] Expected email: {LOGIN_EMAIL}, Expected phone: {LOGIN_PHONE}, Expected password: {LOGIN_PASSWORD}")
            
            # Check if credentials match either email or phone
            valid_email = (email and email == LOGIN_EMAIL) or (account == LOGIN_EMAIL)
            valid_phone = (phone and phone == LOGIN_PHONE) or (account == LOGIN_PHONE)
            valid_password = password == LOGIN_PASSWORD
            
            if (valid_email or valid_phone) and valid_password:
                token = secrets.token_urlsafe(32)
                print(f"[LOGIN] Success! Generating token: {token[:10]}...")
                self._send_json({'token': token})
            else:
                print(f"[LOGIN] Failed! Credentials don't match")
                self._send_json({'message': 'Incorrect email/phone or password'}, status=401)
        else:
            super().do_POST()

    def do_GET(self):
        print(f"[GET] Request path: {self.path}")
        if self.path == '/api/config':
            print(f"[GET] Serving API config")
            self._send_json({'amapKey': AMAP_API_KEY})
        else:
            print(f"[GET] Serving static file: {self.path}")
            super().do_GET()


with socketserver.TCPServer(("0.0.0.0", PORT), BikeRequestHandler) as httpd:
    print(f"HTTP server running at http://localhost:{PORT}/")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\nServer stopped')
        httpd.server_close()
