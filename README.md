# LearnPack Tutor MCP (demo)

One MCP server that turns any AI chat (Claude, ChatGPT…) into a tutor for a course, plus a study web that shares the
same progress. A prototype: not for production.

The interface and the courses are in English. The tutor is told to answer in the language you write in.

## What you need

- **Node.js 22.17 or later** and **git**.
- **An OpenRouter key**, for Rigobot, the tutor inside the study web. Optional: without it, everything else works.
- **[cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)**,
  to connect chats that run in the cloud, such as claude.ai and ChatGPT. Not needed for agents on your own computer.

## Run it

```sh
npm install
cp .env.example .env         # then set OPENROUTER_API_KEY in .env
npm run demo -- --reset      # starts everything, from the initial demo state
```

The first run takes a minute or two: it builds the web and the course content. Then it prints a guide with
every link and step of the demo, also saved to `data/demo.md`. Keep the window open; Ctrl+C stops everything.

| Command | What it does |
|---|---|
| `npm run demo` | Starts the demo and keeps the progress made so far |
| `npm run demo -- --reset` | Starts it from the initial state. Stop any running demo first |
| `npm run demo -- --no-tunnel` | Starts it without the tunnel: the web and local agents only |
| `npm run demo -- --links` | New chat links, from another window, while the demo runs. They last 2 hours |
| `npm run rehearse` | Checks the demo automatically, on a temporary copy |

## The study web

Open <http://localhost:3100>. It only works on your computer, and there are no passwords: choose who you are in the URL.

| Who | Where |
|---|---|
| Ana, a 4Geeks student | <http://localhost:3100/?as=ana> |
| Valentina, a student at Universidad Demo | <http://localhost:3100/?as=valentina> |
| The staff of both institutions, who improve the content | <http://localhost:3100/#/studio> |

## Connect an AI agent over MCP

There are two MCP servers. Both use Streamable HTTP and no sign-in: the key at the end of the URL gives access.

| Server | For | Path | Key |
|---|---|---|---|
| **LearnPack Tutor** | Students | `/mcp/<tutor key>` | `data/tutor-key.txt` |
| **LearnPack Studio** | Staff who improve the content | `/studio/mcp/<creator key>` | `data/creator-key.txt` |

The start of the URL depends on where the agent runs:

- **In the cloud (claude.ai, ChatGPT):** the tunnel's public address. `npm run demo` writes both complete URLs to
  `data/connectors.txt`.
- **On your computer (Claude Code, Codex, Cursor, VS Code…):** `http://localhost:3100`, with no tunnel. For example,
  `http://localhost:3100/mcp/<tutor key>`.

**These URLs work like passwords.** Anyone who has one can use the server while the demo runs, so don't share them or
show them on screen.

The steps below add the Tutor. For the Studio, repeat them with its name and URL. Menus change often: if one doesn't
match, follow the linked documentation.

### Claude (web and desktop)

1. Open [Customize → Connectors](https://claude.ai/customize/connectors) and choose **Add → Add custom connector**.
2. Paste the complete Tutor URL from `data/connectors.txt` and continue.
3. Name it `LearnPack Tutor`, choose **No sign-in** and add it.
4. In a chat, turn it on under **+ → Connectors**.

The free plan allows only one custom connector, and the full demo uses two. On Team and Enterprise, an owner adds them in
**Organization settings → Connectors**.
[Claude's documentation](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

### ChatGPT (web)

1. Open [Plugins](https://chatgpt.com/plugins) and choose **+ → Add custom MCP server**.
2. Name it `LearnPack Tutor`, paste the complete Tutor URL and choose **No authentication**.
3. Accept the warning and choose **Create as a plugin**. Then install it.
4. Start a new chat, type `@` and pick LearnPack Tutor.

Whether you can add one depends on your plan and your workspace's permissions.
[OpenAI's documentation](https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt-beta)

### Claude Code

```sh
claude mcp add --transport http learnpack-tutor http://localhost:3100/mcp/YOUR_TUTOR_KEY
```

Check it with `claude mcp list`. [Documentation](https://code.claude.com/docs/en/mcp)

### Codex

```sh
codex mcp add learnpack-tutor --url http://localhost:3100/mcp/YOUR_TUTOR_KEY
```

Check it with `codex mcp list`. [Documentation](https://developers.openai.com/codex/mcp)

### Cursor

Add this to `~/.cursor/mcp.json`. [Documentation](https://cursor.com/docs/mcp)

```json
{
  "mcpServers": {
    "learnpack-tutor": { "url": "http://localhost:3100/mcp/YOUR_TUTOR_KEY" }
  }
}
```

### VS Code

Run **MCP: Add Server** from the Command Palette, choose **HTTP**, and paste `http://localhost:3100/mcp/<tutor key>`.
[Documentation](https://code.visualstudio.com/docs/copilot/customization/mcp-servers)

### Any other agent

Add a remote server with the **Streamable HTTP** transport, the complete URL and no authentication. If the agent lets you
set headers, you can leave the key out of the URL and send it as `x-tutor-key` (Tutor) or `x-creator-key` (Studio).

## Use it from the chat

**As a student.** In a lesson of the study web, press **Open in Claude**. It opens Claude with a message ready to send,
and copies that message. To use another agent, paste it there. It carries a code (`lp_…`) that tells the tutor who is
studying and which lesson:

> I want to review «Different kinds of information» from my 4Geeks course in LearnPack Tutor. My code is lp_…

Then ask for what you need: "explain this", "give me the quiz", "write the code for me". Quizzes are graded on the server,
and the progress appears in the web. Without a code, the tutor assumes you are Ana.

**As staff.** In the [studio](http://localhost:3100/#/studio), choose a person and press **Improve with AI** on a signal.
It works the same way, with the Studio server and a code that starts with `lps_`. The agent only leaves a draft: a person
sends it for approval from the web.

Some chats show quizzes and progress as interactive cards; the others show them as text.

## If something fails

| Problem | What to do |
|---|---|
| The chat can't reach the server | Check that the demo is still running. Without a fixed address, the public URL changes on every start: delete the connector and add it again with the new URL |
| The session code expired | Press **Open in Claude** again, or run `npm run demo -- --links` |
| Rigobot says it isn't configured | Set `OPENROUTER_API_KEY` in `.env` and restart the demo |
| Port 3100 or 3443 is in use | Close the other program, or set `PORT` and `HTTPS_PORT` in `.env` |
| Someone may have seen a connector URL | Stop the demo, run `npm run keys:rotate`, and add the connectors again |

## A fixed public address (optional)

With a named Cloudflare tunnel the URL never changes, so you add the connectors only once. In Cloudflare, create a tunnel
with a public hostname that points to `HTTPS` → `localhost:3443`, with **No TLS Verify** on. Then set `TUNNEL_URL` and
`CLOUDFLARE_TUNNEL_TOKEN` in `.env`.
