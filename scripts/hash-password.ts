/**
 * Generate an argon2id hash for the organizer password.
 *
 *   npm run hash:password -- "your-password-here"
 *
 * Paste the printed hash into ORGANIZER_PASSWORD_HASH. The plaintext never
 * leaves your machine and is never stored.
 */
import { hash } from "@node-rs/argon2";

async function main() {
  const password = process.argv[2];
  if (!password) {
    console.error('Usage: npm run hash:password -- "your-password"');
    process.exit(1);
  }
  // OWASP-recommended argon2id parameters.
  const digest = await hash(password, {
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  console.log(digest);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
