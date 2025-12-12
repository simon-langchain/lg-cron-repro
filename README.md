# LangGraph Cron Reproduction Test

This project demonstrates and tests cron-based thread creation in LangGraph.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   - Copy `.env.example` to `.env`
   - Fill in your LangGraph API credentials:
     - `LANGGRAPH_API_URL`: Your LangGraph API endpoint
     - `LANGGRAPH_API_KEY`: Your API key

## Running the Test

Run the reproduction script:

```bash
npm start
```

Or use:

```bash
npm run dev
```

## What This Tests

The script:
1. Creates a stateless cron that runs every minute
2. Polls for the run to appear
3. Tests thread visibility via search
4. Tests thread visibility via direct GET
5. Cleans up the test cron

## Configuration

Edit `ASSISTANT_ID` in `repro_issue.ts` to match your deployment's graph/assistant ID.

## Requirements

- Node.js 18+
- Valid LangGraph API credentials
- A deployed LangGraph assistant/agent
