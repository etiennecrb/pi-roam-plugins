// What makes a site an agent runs in a Sprite open at the Sprite's own address at Fly, which lets in only the
// organization's admins, signed in there. Nothing of it goes through Pi.

/**
 * `open <port>`: has Fly send the Sprite's address to this program, which it starts again at each wake. `close`: no more.
 * `serve <listen> <port>`: that program. It sends each request on to the site as from this machine itself: a
 * development server listens on localhost only, and refuses a host it doesn't know. It is the image's own Python, which
 * no project changes.
 */
export const PREVIEW = String.raw`
import json, os, socket, socketserver, subprocess, sys, threading

# Fly's short address reaches the service of this name. The others' have the Sprite's whole name and the organization's
# in them: longer than a name on the internet may be.
SERVICE = "http"
# Above what the system gives to connections, and where no site is.
LISTEN = 61080
# Where a new Sprite has it.
UNUSED = "8080"
HEAD = 64 * 1024
LOCAL = ("localhost", "127.0.0.1")

NOBODY = {
    "en": ("Nothing to see yet", "No site answers on port %d in this session. Ask its agent to start it, then reload this page."),
    "fr": ("Rien à voir pour l’instant", "Aucun site ne répond sur le port %d dans cette session. Demandez à son agent de le lancer, puis rechargez cette page."),
}
PAGE = """<!doctype html><html lang="%s"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>%s</title><body style="font:16px/1.5 system-ui;max-width:32em;margin:20vh auto;padding:0 1em"><h1>%s</h1><p>%s</p>"""


def sprite_env(*arguments):
    run = subprocess.run(["sprite-env", "services", *arguments], capture_output=True, text=True, timeout=30)
    if run.returncode != 0:
        sys.exit((run.stderr or run.stdout).strip() or "sprite-env failed")
    return run.stdout


def running():
    """What the service runs, if it does."""
    service = json.loads(sprite_env("list"))["services"].get(SERVICE) or {}
    return (service.get("process") or {}).get("argv") or []


def head_of(source, data=b""):
    """The bytes up to a head's end, data first, and those that came after it."""
    while b"\r\n\r\n" not in data:
        more = source.recv(65536) if len(data) < HEAD else b""
        if not more:
            return None, data
        data += more
    head, rest = data.split(b"\r\n\r\n", 1)
    return head.decode("latin-1").split("\r\n"), rest


def joined(lines, rest=b""):
    return "\r\n".join([*lines, "", ""]).encode("latin-1") + rest


def fields(lines):
    return [(name.strip(), value.strip()) for name, _, value in (line.partition(":") for line in lines[1:])]


def asked(lines, port):
    """A request as the site would have it from this machine, and the address it was sent to."""
    headers = fields(lines)
    host = next((value for name, value in headers if name.lower() == "host"), "")
    upgrade = any(name.lower() == "upgrade" for name, _ in headers)
    out = [lines[0], "Host: localhost:%d" % port]
    for name, value in headers:
        lower = name.lower()
        if lower in ("host", "connection", "keep-alive", "expect", "x-forwarded-host", "x-forwarded-proto"):
            continue
        if lower == "origin" and value == "https://" + host:
            value = "http://localhost:%d" % port
        out.append("%s: %s" % (name, value))
    out += ["X-Forwarded-Host: " + host, "X-Forwarded-Proto: https"]
    # One request a connection: the next one's head is to be read too.
    return [*out, "Connection: " + ("Upgrade" if upgrade else "close")], host


def switched(lines):
    """Whether it is no HTTP from here on, as for a page that updates itself."""
    return lines[0].split(" ")[1] == "101"


def answered(lines, port, host):
    """The site's answer, which may send the browser to the address the site thinks it has."""
    out = [lines[0]]
    for name, value in fields(lines):
        lower = name.lower()
        if lower in ("connection", "keep-alive") and not switched(lines):
            continue
        for own in ("http://%s:%d" % (one, port) for one in LOCAL):
            if lower == "location" and (value + "/").startswith(own + "/"):
                value = "https://" + host + value[len(own):]
        out.append("%s: %s" % (name, value))
    return out if switched(lines) else [*out, "Connection: close"]


def pour(source, target):
    try:
        while data := source.recv(65536):
            target.sendall(data)
    except OSError:
        pass
    # One that left ends the other, which may be a stream without an end.
    for side in (source, target):
        try:
            side.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass


def reached(port):
    """The site, on whichever of this machine's own addresses it listens."""
    for own in ("127.0.0.1", "::1"):
        try:
            return socket.create_connection((own, port), timeout=10)
        except OSError:
            pass
    return None


def relay(browser, port):
    lines, rest = head_of(browser)
    if lines is None:
        return
    request, host = asked(lines, port)
    site = reached(port)
    if site is None:
        return nobody(browser, lines, port)
    with site:
        site.settimeout(None)
        site.sendall(joined(request, rest))
        threading.Thread(target=pour, args=(browser, site), daemon=True).start()
        lines, rest = head_of(site)
        # A word before the answer, which nobody waits for.
        while lines and lines[0].split(" ")[1][:1] == "1" and not switched(lines):
            lines, rest = head_of(site, rest)
        if lines is None:
            return browser.sendall(rest)
        browser.sendall(joined(answered(lines, port, host), rest))
        pour(site, browser)


def nobody(browser, lines, port):
    said = next((value for name, value in fields(lines) if name.lower() == "accept-language"), "")
    language = "fr" if said.lower().startswith("fr") else "en"
    title, text = NOBODY[language]
    body = (PAGE % (language, title, title, text % port)).encode()
    kind = ["HTTP/1.1 502 Bad Gateway", "Content-Type: text/html; charset=utf-8", "Cache-Control: no-store"]
    browser.sendall(joined([*kind, "Content-Length: %d" % len(body), "Connection: close"], body))


class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        try:
            relay(self.request, self.server.port)
        except OSError:
            pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128


def main(action, *ports):
    if action == "open":
        other = running()
        if other and "serve" not in other:
            sys.exit("This Sprite's address is in use: its service '%s' runs %s" % (SERVICE, " ".join(other)))
        command = ["/usr/bin/python3", os.path.abspath(__file__), "serve", str(LISTEN), ports[0]]
        sprite_env("create", SERVICE, "--http-port", str(LISTEN), "--restart", "always", "--", *command)
        sprite_env("restart", SERVICE)
    elif action == "close":
        # Fly keeps this service for good: as in a new Sprite, it runs nothing.
        if "serve" in running():
            sprite_env("create", SERVICE, "--http-port", UNUSED)
    else:
        with Server(("0.0.0.0", int(ports[0])), Handler) as server:
            server.port = int(ports[1])
            server.serve_forever()


main(*sys.argv[1:])
`;
