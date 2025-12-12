import { Client } from "@langchain/langgraph-sdk";
import * as dotenv from "dotenv";

dotenv.config();

// CONFIGURATION
const UNIQUE_USER_ID = `test_user_${Date.now()}`; // Unique ID to isolate this test

async function runReproduction() {
  const apiUrl = process.env.LANGGRAPH_API_URL;
  const apiKey = process.env.LANGGRAPH_API_KEY;
  const assistantId = process.env.ASSISTANT_ID;
  
  if (!apiUrl || !apiKey || !assistantId) {
    throw new Error("LANGGRAPH_API_URL, LANGGRAPH_API_KEY, and ASSISTANT_ID must be set in .env file");
  }
  
  const client = new Client({
    apiUrl,
    apiKey,
  });

  console.log(`\n--- STARTING REPRODUCTION TEST ---`);
  console.log(`Target User ID: ${UNIQUE_USER_ID}`);

  try {
    // 1. Create a Stateless Cron (Runs every minute: * * * * *)
    console.log(`\n[1] Creating Stateless Cron...`);
    const cron = await client.crons.create(assistantId, {
      schedule: "* * * * *", // Run every minute to ensure we catch a run quickly
      input: { messages: [{ role: "user", content: "Ping" }] },
      metadata: {
        userId: UNIQUE_USER_ID,
        owner: UNIQUE_USER_ID,
        test_run: "true"
      }
    });
    console.log(`✅ Cron Created. ID: ${cron.cron_id}`);

    // 2. Poll for the Run to appear
    console.log(`\n[2] Waiting for Cron to trigger (Polling Runs API)...`);
    let foundRun = null;
    let attempts = 0;
    const maxAttempts = 15; // Wait ~2.5 minutes max

    while (!foundRun && attempts < maxAttempts) {
      process.stdout.write("."); // loading indicator
      await new Promise(r => setTimeout(r, 10000)); // Wait 10s

      // For stateless crons, we need to search threads that were created with our metadata
      const threads = await client.threads.search({
        metadata: { userId: UNIQUE_USER_ID },
        limit: 100
      });

      // Find a thread and check if it has runs
      for (const thread of threads) {
        try {
          const runs = await client.runs.list(thread.thread_id, { limit: 1 });
          if (runs.length > 0) {
            foundRun = runs[0];
            if (foundRun) {
              console.log(`\n✅ Run Detected! Run ID: ${foundRun.run_id}`);
              console.log(`   > Run implies a thread was created. Thread ID: ${foundRun.thread_id}`);
              break;
            }
          }
        } catch (e) {
          // Thread might not have runs yet, continue
          continue;
        }
      }
      
      attempts++;
    }

    if (!foundRun) {
      console.error("\n❌ Timed out waiting for Cron to execute. Test Aborted.");
      // Cleanup cron
      await client.crons.delete(cron.cron_id);
      return;
    }

    const generatedThreadId = foundRun.thread_id;

    // 3. THE FAIL STATE: Try to fetch the thread via Search
    console.log(`\n[3] Testing Thread Visibility via SEARCH (filtering by metadata)...`);
    const searchResults = await client.threads.search({
      metadata: { userId: UNIQUE_USER_ID }
    });

    if (searchResults.length === 0) {
      console.error(`❌ FAIL: Thread search returned 0 results for userId: ${UNIQUE_USER_ID}`);
    } else {
      console.log(`✅ SUCCESS: Thread found via search.`);
      console.log(`   > Found ${searchResults.length} thread(s)`);
      const firstThread = searchResults[0];
      if (firstThread) {
        console.log(`   > Thread ID: ${firstThread.thread_id}`);
        console.log(`   > Metadata:`, JSON.stringify(firstThread.metadata, null, 2));
      }
    }

    // 4. THE FAIL STATE: Try to fetch the thread directly by ID
    console.log(`\n[4] Testing Thread Visibility via DIRECT GET...`);
    try {
      const thread = await client.threads.get(generatedThreadId);
      console.log(`✅ SUCCESS: Thread fetched directly.`);
      console.log(`   > Thread ID: ${thread.thread_id}`);
      console.log(`   > Created At: ${thread.created_at}`);
      console.log(`   > Status: ${thread.status}`);
      console.log(`   > Metadata:`, JSON.stringify(thread.metadata, null, 2));
    } catch (error: any) {
      if (error.status === 404 || error.message?.includes("404")) {
        console.error(`❌ FAIL: API returned 404 Not Found for Thread ID: ${generatedThreadId}`);
        console.error(`   > Proof: Run ${foundRun.run_id} exists and points to this thread, but API cannot see it.`);
      } else {
        console.error(`❌ ERROR: Unexpected error fetching thread:`, error.message);
      }
    }

    // Cleanup
    console.log(`\n[Cleanup] Deleting test cron...`);
    await client.crons.delete(cron.cron_id);

  } catch (e) {
    console.error("Critical Error in Test Script:", e);
  }
}

runReproduction();