const { databaseConfig } = require('./config');
const { openStore } = require('./stores');
const { createUser } = require('./auth');
async function main() {
  const [role, name, email] = process.argv.slice(2);
  const password = process.env.PORTAL_PASSWORD;
  if (!role || !name || !email || !password) throw new Error('Missing account fields');
  const store = await openStore(await databaseConfig());
  try {
    const user = await createUser(store, { role, name, email, password });
    console.log('Created ' + user.role + ' account ' + user.email + ' (' + user.id + ')');
  } finally {
    await store.close();
  }
}
main().catch(() => {
  console.error('Account creation failed. Check database configuration, account uniqueness and input. Usage: set PORTAL_PASSWORD, then npm run provision -- <role> "Full name" email');
  process.exitCode = 1;
});
