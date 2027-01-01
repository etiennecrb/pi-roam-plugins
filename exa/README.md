# Exa

[Exa](https://exa.ai)'s web search for your agents, with your own API key. Exa's MCP server works without a key at a low rate; Pi's MCP servers take no key, only a sign-in in the browser. This plugin keeps the key in Pi's vault and gives it to Exa's server.

## Using it

In the Settings of a workspace, **+ New**, **Exa key**, and paste a key from [Exa's dashboard](https://dashboard.exa.ai/api-keys). Exa is asked whether it knows the key, without a search. The MCP server `exa` then appears beside it, and every agent at that place and below has its tools, `mcp__exa__…`.

- **Another key:** open the Exa key, **Replace the key**.
- **Two places, two keys:** make one in each.
- **Deleting** the key deletes its MCP server, and the other way round.
- An `exa` server you had without a key stays: delete it, or the tools of one of the two get a longer name.

## Where the key goes

- **Kept in Pi's vault,** encrypted, as the sign-in of a model provider. Pi's backups hold it encrypted, without the vault's key.
- **Sent to Exa alone:** `https://mcp.exa.ai/mcp`, and `https://api.exa.ai` once to check it. Neither address can be changed.
- **Never shown again,** to you or to an agent. Agents use the tools: what they search is billed to your key.

Only a person who is an Editor of the place can add a key or replace it.

## Working on it

`flow.ts` asks for the key and checks it, `server.ts` keeps it and makes the MCP server, `store.ts` remembers which goes with which. `npm run check`, `npm test` and `npm run test:browser`, with an Exa of the tests' own.
