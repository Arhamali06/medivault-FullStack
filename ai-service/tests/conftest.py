"""The service with a pretend language model."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import get_settings

KEY = "only-for-these-tests-0123456789-abcdef"
MODEL_KEY = "only-for-the-pretend-model"


class Model(BaseHTTPRequestHandler):
    """Plays the language model."""

    answer: object = None
    status = 200
    asked: list[dict] = []

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        Model.asked.append({"path": self.path, "key": self.headers["Authorization"], **body})
        text = Model.answer if isinstance(Model.answer, str) else json.dumps(Model.answer)
        content = json.dumps({"choices": [{"message": {"content": text}}]}).encode()
        self.send_response(Model.status)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, *_):
        pass


@pytest.fixture
def client(monkeypatch):
    server = HTTPServer(("127.0.0.1", 0), Model)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    Model.asked, Model.status = [], 200
    monkeypatch.setenv("AI_SERVICE_KEY", KEY)
    monkeypatch.setenv("LLM_API_KEY", MODEL_KEY)
    monkeypatch.setenv("LLM_URL", f"http://127.0.0.1:{server.server_port}/v1")
    get_settings.cache_clear()
    with TestClient(main.app, headers={"X-Service-Key": KEY}) as client:
        yield client
    get_settings.cache_clear()
    server.shutdown()
    server.server_close()
