/* eslint-disable no-console */
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const { PlatformUser } = require('./models');

async function run() {
  const email = (process.argv[2] || 'superadmin@12thway.com').toLowerCase().trim();
  const password = process.argv[3] || process.env.PLATFORM_ADMIN_PASSWORD || 'SuperAdmin@123';
  const name = process.argv[4] || 'Super Admin';

  await connectDB();

  let user = await PlatformUser.findOne({ email }).select('+password');
  if (user) {
    user.password = password;
    user.name = name;
    user.role = 'super_admin';
    user.status = 'active';
    await user.save();
    console.log(`Updated platform super admin: ${email}`);
  } else {
    user = await PlatformUser.create({
      name,
      email,
      password,
      role: 'super_admin',
      status: 'active',
    });
    console.log(`Created platform super admin: ${email}`);
  }

  await mongoose.connection.close();
  process.exit(0);
}

run().catch(async (err) => {
  console.error('Failed:', err.message);
  try { await mongoose.connection.close(); } catch (e) { /* noop */ }
  process.exit(1);
});
