// What makes `git` and `gh` reach GitHub from a Sprite without a token in it: two of Fly's connectors, which add it to what
// the Sprite sends. This program goes to each Sprite with pi-env, and looks for them at each connection.

/**
 * Without arguments: has git reach github.com through its connector, and puts a `gh` before the image's. As that `gh`:
 * runs the real one, all of whose requests go to a socket of this program's, which sends those for GitHub's API on to
 * the other connector. It is the image's own Python, which no project changes.
 */
export const GITHUB = String.raw`
import fcntl, http.client, http.server, json, os, shutil, signal, socketserver, subprocess, sys, tempfile, threading
from urllib.parse import urlsplit

HOME = os.path.expanduser("~")
KEPT = HOME + "/.cache/pi-roam"
OURS = HOME + "/.local/bin/gh"
GITCONFIG = KEPT + "/github.gitconfig"
API = KEPT + "/github-api"


def read(path):
    try:
        with open(path) as file:
            return file.read()
    except OSError:
        return ""


def write(path, text, mode=0o644):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".new", "w") as file:
        file.write(text)
    os.chmod(path + ".new", mode)
    os.replace(path + ".new", path)


def git(*arguments):
    run = subprocess.run(["git", "config", "--global", *arguments], capture_output=True, text=True)
    return run.stdout.strip()


def setup():
    with open(KEPT + "/github.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        run = subprocess.run(["sprite-env", "connectors", "list"], capture_output=True, timeout=10, check=True)
        found = json.loads(run.stdout).get("connections") or []
        by = lambda test: next((one["gateway_base_url"].rstrip("/") for one in found if test(one)), "")
        code = by(lambda one: (one.get("base_api_url") or "").rstrip("/") == "https://github.com")
        api = by(lambda one: one.get("provider") == "github")

        spellings = ["https://github.com/", "git@github.com:", "ssh://git@github.com/"]
        lines = ['[url "%s/"]' % code] + ["\tinsteadOf = " + one for one in spellings] if code else []
        if GITCONFIG not in git("--get-all", "include.path").split("\n"):
            git("--add", "include.path", GITCONFIG)
        write(API, api)
        if api:
            write(KEPT + "/github.py", read(__file__))
            write(KEPT + "/gh-bin/git", GIT, 0o755)
            # A person's own stays.
            if not os.path.exists(OURS) or "github.py" in read(OURS):
                write(OURS, '#!/bin/sh\nexec /usr/bin/python3 "%s/github.py" gh "$@"\n' % KEPT, 0o755)
            # Commits are the token's owner's, unless someone said whose: the image names a Sprite.
            if git("user.email") in ("", "noreply@sprites.dev"):
                status, body = ask(api, "/user")
                if status == 200:
                    user = json.loads(body)
                    git("user.name", user.get("name") or user["login"])
                    git("user.email", "%s+%s@users.noreply.github.com" % (user["id"], user["login"]))
        # Last: it says that all this was done once.
        write(GITCONFIG, "\n".join(lines + [""]))


# gh takes the repository from here: as it was cloned, not as git rewrites it.
GIT = """#!/bin/sh
case " $* " in *" remote -v "*) export GIT_CONFIG_GLOBAL=/dev/null ;; esac
PATH=$(echo "$PATH" | cut -d: -f2-)
exec git "$@"
"""


def connect(base, timeout=120):
    kind = http.client.HTTPSConnection if base.scheme == "https" else http.client.HTTPConnection
    return kind(base.netloc, timeout=timeout)


def ask(api, path):
    base = urlsplit(api)
    connection = connect(base, 10)
    connection.request("GET", base.path + path, headers={"User-Agent": "pi-roam"})
    answer = connection.getresponse()
    return answer.status, answer.read()


class Relay(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    api = ""
    # They are about one connection, and the connector brings its own token.
    DROPPED = {"authorization", "host", "connection", "keep-alive", "transfer-encoding"}

    def relay(self):
        self.close_connection = True
        host = self.headers.get("Host", "")
        if host == "uploads.github.com":
            return self.say(501, "Fly's connector doesn't reach uploads.github.com: attach the files on GitHub's page")
        # Others are where GitHub's API sends gh for a log or an archive, by an address that is its own key.
        base = urlsplit(self.api if host == "api.github.com" else "https://" + host)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        headers = {name: value for name, value in self.headers.items() if name.lower() not in self.DROPPED}
        try:
            connection = connect(base)
            connection.request(self.command, base.path + self.path, body or None, headers)
            answer = connection.getresponse()
        except (OSError, http.client.HTTPException) as error:
            return self.say(502, "%s didn't answer: %s" % (base.netloc, error))
        self.send_response_only(answer.status)
        for name, value in answer.getheaders():
            if name.lower() not in self.DROPPED:
                self.send_header(name, value)
        self.send_header("Connection", "close")
        self.end_headers()
        shutil.copyfileobj(answer, self.wfile)

    def say(self, status, message):
        body = json.dumps({"message": message}).encode()
        self.send_response_only(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = relay

    def log_message(self, *_):
        pass


class Server(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
    daemon_threads = True

    # One that gh left before its answer.
    def handle_error(self, *_):
        pass


def gh(arguments):
    path = [one for one in os.environ.get("PATH", "").split(":") if one != os.path.dirname(OURS)]
    real = shutil.which("gh", path=":".join(path))
    if real is None:
        sys.exit("gh isn't installed")
    own = os.environ.get("GH_CONFIG_DIR") or HOME + "/.config/gh"
    api = read(API)
    # Someone signed in here by hand, or does it now, or changes gh's own settings.
    signed = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or os.path.exists(own + "/hosts.yml")
    settings = arguments[:1] in (["config"], ["alias"]) or arguments[:2] == ["auth", "login"]
    if not api or signed or settings:
        os.execv(real, [real, *arguments])
    with tempfile.TemporaryDirectory(prefix="gh-") as folder:
        Relay.api = api
        server = Server(folder + "/socket", Relay)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        kept = [line for line in read(own + "/config.yml").split("\n") if not line.startswith("http_unix_socket:")]
        write(folder + "/config.yml", "\n".join([*kept, "http_unix_socket: %s/socket" % folder, ""]))
        # It wants a token, which never leaves here.
        ours = {"GH_CONFIG_DIR": folder, "GH_TOKEN": "fly-adds-it", "PATH": KEPT + "/gh-bin:" + os.environ.get("PATH", "")}
        child = subprocess.Popen([real, *arguments], env={**os.environ, **ours})
        # A terminal's Ctrl+C reaches gh by itself.
        signal.signal(signal.SIGINT, lambda *_: None)
        signal.signal(signal.SIGTERM, lambda *_: child.terminate())
        code = child.wait()
    sys.exit(code if code >= 0 else 128 - code)


if sys.argv[1:2] == ["gh"]:
    gh(sys.argv[2:])
else:
    setup()
`;
