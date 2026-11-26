# Pair Interview Room

Practice front-end and design engineering interviews with Claude as your interviewer.

You get a static component design and some base markup, then rebuild it in plain HTML and CSS against a 45-minute timer. Claude plays a senior design engineer: it answers your questions about the spec, watches your code as you run it, brings up follow-ups on states, motion and accessibility, and scores the session at the end.

![The interview room: interviewer chat on the left, HTML and CSS editors in the middle, the target design on the right](docs/session.png)

## Features

- **Four practice problems**: pricing card, feature card grid, navigation with a dropdown, and a customer testimonial with a drifting gradient background. Each has a target design, base markup and a hidden reference solution the interviewer uses.
- **An interviewer that talks back.** Ask about exact values, think out loud, and get follow-up questions the way you would in a real pair session. Every message shares your current code automatically.
- **Watch my runs.** When you press Run, the interviewer looks at your code and speaks up only when a real interviewer would.
- **Compare with the design.** Switch between Result, Target and Overlay views. Inspect the target to read sizes, colors and type, or open the Spec tab for tokens, spacing, shadows and motion.
- **A real editor feel.** Syntax highlighting, bracket matching, HTML and CSS autocomplete (can be turned off), VS Code style indentation, and Prettify.
- **Scorecard and coaching.** End the session for a debrief on visual fidelity, semantic HTML, CSS structure, animation, accessibility and communication. Then keep chatting with a coach who can suggest concrete code changes.
- **Optional voice.** The interviewer's replies can be read aloud with your browser's voices.

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer and a Claude API key.

```bash
git clone https://github.com/nobitazyc/pair-interview-room.git
cd pair-interview-room
cp .env.example .env
```

Open `.env` and paste your key from the [Claude Console](https://console.anthropic.com/settings/keys):

```
ANTHROPIC_API_KEY=sk-ant-...
```

Then start the app:

```bash
npm start
```

Open **http://localhost:5173**, pick a problem and start the interview. There's nothing to install: the server uses only Node's built-in modules.

## Configuration

All settings live in `.env`:

| Variable | Default | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | none | Your Claude API key (required) |
| `CLAUDE_MODEL` | `claude-sonnet-5-5` | The model the interviewer and coach use |
| `CLAUDE_MODEL_SCORING` | same as `CLAUDE_MODEL` | Optionally a stronger model for the end-of-session scorecard |
| `PORT` | `5173` | Local port |

## How it works

```
browser (public/index.html)  →  local server (server.js)  →  Claude API
```

- `public/index.html` is the whole app: editor, preview, problems and prompts, in one file.
- `public/claude-client.js` sends the interviewer's requests to the local server.
- `server.js` serves the page and forwards those requests to the Claude API with your key.

Your API key stays on your machine and is never sent to the browser. The server only listens on `127.0.0.1`.

## Privacy and cost

- Your conversation and code are sent to the Claude API to generate the interviewer's replies. Sessions are saved only in your browser's local storage.
- API usage is billed to your own Anthropic account. A 45-minute session is a few dozen requests; *Watch my runs* adds one request per Run, so turn it off if you want to keep usage low.

## Adding your own problems

Problems are defined in the `PROBLEMS` array near the top of the script in `public/index.html`. Each one has:

- `title`, `blurb` and `brief`: what the candidate sees
- `starterHtml` and `starterCss`: the base markup
- `refHtml` and `refCss`: the target design, which also serves as the interviewer's hidden reference
- `notes`, `motion` and `followups`: what the interviewer knows and what it may ask
- `canvas`: the width the design is drawn at

Copy an existing problem, change the fields, and reload the page.

## Tips for practice

- Turn **Autocomplete** off to match an interview editor.
- Keep MDN open in another tab; docs are fair game in most interviews.
- Talk through your choices as you go. The scorecard rates communication as well as code.

## License

[MIT](LICENSE)
