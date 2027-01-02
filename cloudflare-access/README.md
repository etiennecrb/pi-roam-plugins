# Cloudflare Access

Signs you in to your Pi with [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/). Behind it, Access has already asked who you are, and Pi asks again, with a link to open in each browser. With this plugin, whom Access let in as the owner is signed in as the page opens.

It is the one way in for an app on an iPhone's home screen: a link opens in Safari, whose sign-ins the app doesn't share.

## Setting it up

Pi is behind Access already: a self-hosted application on your Pi's host name, and a tunnel or a proxy that brings it to Pi. Then, in your Pi's config folder, beside `pi.json` (`~/.config/pi/server/default/`), write `etiennecrb.cloudflare-access.json`:

```jsonc
{
	"team": "example", // as in example.cloudflareaccess.com
	"audience": "0123…cdef", // the application's AUD tag, 64 characters
	"owner": "ada@example.com" // the address you sign in to Access with
}
```

Nothing in it is secret. Without the file, the plugin signs nobody in. `pi-roam config` says whether it is in use.

## What it trusts

**Access then decides alone who uses your Pi as you.** Whoever can sign in there with your address can run commands on its machine. If Access sends a code by email, that is whoever reads your email: protect it with a second factor.

- **The token Access signs,** and nothing else: its signature by the team's key, its team, its application, its expiry. Access's plain header with the address is never read, as anyone could send it.
- **One address,** the owner's. Anyone else whom Access lets in sees Pi signed out, and needs a link or an invite as before.
- **The other ways in stay** as they are: Pi's links, and Radius.

## Signing out

**Sign out** holds until you open Pi in a new tab, or start its app again: then Access signs you in. To end it, sign out of Access too (`https://<your Pi>/cdn-cgi/access/logout`). A sign-in made here is in **Your settings**, **Sign-ins**, like any other, and can be ended there.

## Working on it

`access.ts` reads the tokens, `server.ts` is the provider, `signed-out.ts` the script Pi's signed-out page runs. `npm run check`, `npm test` and `npm run test:browser`.
