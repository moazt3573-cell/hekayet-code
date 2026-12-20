import fs from 'node:fs';
import { Agentboxd } from 'agentboxd';

const DEFAULT_WEBHOOK_URL = 'https://agent.example.com/hooks/mail';
const DEFAULT_BASE_URL = 'https://api.agentboxd.com';
const REQUIRED_EVENTS = ['message.received', 'message.enriched', 'message.released'];

function parseArgs(argv) {
  let url = process.env.AGENTBOXD_WEBHOOK_URL?.trim() || DEFAULT_WEBHOOK_URL;
  let writeSecretFile = null;
  let printSecret = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--url' && argv[i + 1]) {
      url = argv[i + 1].trim();
      i += 1;
    } else if (arg === '--write-secret-file' && argv[i + 1]) {
      writeSecretFile = argv[i + 1].trim();
      i += 1;
    } else if (arg === '--print-secret') {
      printSecret = true;
    }
  }

  return { url, writeSecretFile, printSecret };
}

async function main() {
  const apiKey = process.env.AGENTBOXD_API_KEY?.trim();
  if (!apiKey) {
    console.error(
      'Missing AGENTBOXD_API_KEY environment variable. Set it before running this script (never commit or print the key).',
    );
    process.exit(1);
  }

  const baseUrl = (process.env.AGENTBOXD_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const { url, writeSecretFile, printSecret } = parseArgs(process.argv.slice(2));

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    console.error('Invalid webhook URL:', url);
    process.exit(1);
  }
  if (parsedUrl.protocol !== 'https:') {
    console.error('Webhook URL must use https://');
    process.exit(1);
  }

  const client = new Agentboxd({ apiKey, baseUrl });

  const webhook = await client.webhooks.create({
    url,
    events: REQUIRED_EVENTS,
    payload: 'envelope',
  });

  console.log(
    JSON.stringify(
      {
        registered: true,
        id: webhook.id,
        url: webhook.url,
        events: webhook.events,
        payload: webhook.payload ?? 'envelope',
        secretReturned: Boolean(webhook.secret),
        secretHint: webhook.secret_hint ?? null,
      },
      null,
      2,
    ),
  );

  if (webhook.secret) {
    if (writeSecretFile) {
      fs.writeFileSync(
        writeSecretFile,
        `AGENTBOXD_WEBHOOK_SECRET=${webhook.secret}\n`,
        { mode: 0o600 },
      );
      console.log(`Saved AGENTBOXD_WEBHOOK_SECRET to ${writeSecretFile} (mode 0600). Move it to your secrets manager and delete the file.`);
    } else if (printSecret) {
      console.log(`AGENTBOXD_WEBHOOK_SECRET=${webhook.secret}`);
    } else {
      console.log(
        'Signing secret was returned once by Agentboxd. Re-run with --write-secret-file .webhook.secret.env (mode 0600) or --print-secret to capture it for your secrets manager.',
      );
    }
  }
}

main().catch((err) => {
  console.error(
    'Failed to register Agentboxd webhook:',
    err instanceof Error ? `${err.name}: ${err.message}` : 'UnknownError',
  );
  process.exit(1);
});
