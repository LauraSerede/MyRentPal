// Resets the demo accounts and their data without starting the server.
// Usage (from server/):  npm run demo:reset
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { resetDemoData, DEMO_ACCOUNTS, DEMO_PASSWORD } = require('../services/demo');

(async () => {
  await connectDB();
  await resetDemoData();
  for (const { role, email } of Object.values(DEMO_ACCOUNTS)) {
    console.log(`  ${role.padEnd(8)} ${email} / ${DEMO_PASSWORD}`);
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
