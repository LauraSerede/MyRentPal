// server/services/demo.js
// Demo mode for the public portfolio deployment (DEMO_MODE=true).
// - Two shared demo accounts, a landlord and a tenant, with listings, a tenancy, rent
//   history and maintenance requests, so visitors can try the app without signing up.
// - The demo data is reset when the server starts and every night, so whatever visitors
//   change or upload is cleared.
// - M-Pesa STK pushes go to Safaricom's sandbox test number (see routes/mpesaRoutes.js).

const bcrypt = require('bcryptjs');
const cron = require('node-cron');
const User = require('../models/userModel');
const Property = require('../models/propertyModel');
const RentalApplication = require('../models/rentalApplicationModel');
const Payment = require('../models/paymentModel');
const MaintenanceRequest = require('../models/maintenanceModel');
const MpesaTransaction = require('../models/mpesaTransactionModel');
const { assignAccountNumber } = require('./accountNumber');

const isDemoMode = () => process.env.DEMO_MODE === 'true';

// Safaricom's Daraja sandbox test phone number. STK pushes to it never reach a real phone.
const SANDBOX_TEST_MSISDN = '254708374149';

// These are shown on the login page, so they are not secrets.
// Keep them in sync with client/src/lib/demo.js.
const DEMO_ACCOUNTS = {
  landlord: { name: 'Wanjiku (demo landlord)', email: 'landlord@demo.myrentpal.app', role: 'landlord', phone: '0700000001' },
  tenant: { name: 'Otieno (demo tenant)', email: 'tenant@demo.myrentpal.app', role: 'tenant', phone: '0708374149' },
};
const DEMO_PASSWORD = 'demo-rentpal-2026';

const firstOfMonth = (monthsAgo) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
};

// Updates the demo users in place rather than deleting them, so a visitor who is already
// logged in keeps a working session (their token points at the same user id).
async function upsertDemoUser(account, passwordHash) {
  return User.findOneAndUpdate(
    { email: account.email },
    { ...account, password: passwordHash },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function resetDemoData() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const landlord = await upsertDemoUser(DEMO_ACCOUNTS.landlord, passwordHash);
  const tenant = await upsertDemoUser(DEMO_ACCOUNTS.tenant, passwordHash);
  const demoIds = [landlord._id, tenant._id];

  // Clear everything the demo accounts own or touch, including what visitors added.
  const touchesDemo = { $or: [{ landlord: { $in: demoIds } }, { tenant: { $in: demoIds } }] };
  await Promise.all([
    RentalApplication.deleteMany(touchesDemo),
    Payment.deleteMany(touchesDemo),
    MaintenanceRequest.deleteMany(touchesDemo),
    MpesaTransaction.deleteMany(touchesDemo),
  ]);
  await Property.deleteMany({ landlord: landlord._id });

  // Images live in client/public, so they load from the front-end's own address.
  const [kilimani, roysambu] = await Property.insertMany([
    {
      landlord: landlord._id,
      title: '2-bedroom apartment in Kilimani',
      description: 'Bright second-floor apartment with a balcony, borehole water and backup power. Ten minutes from Yaya Centre.',
      address: { street: 'Argwings Kodhek Road', city: 'Nairobi', state: 'Nairobi County', country: 'Kenya' },
      rentPerMonth: 45000,
      bedrooms: 2,
      bathrooms: 2,
      propertyType: 'apartment',
      isAvailable: false, // let to the demo tenant below
      images: ['/apartment.png'],
      features: ['Balcony', 'Borehole water', 'Backup generator', 'Parking'],
    },
    {
      landlord: landlord._id,
      title: 'Bedsitter in Roysambu',
      description: 'Compact bedsitter close to Thika Road and TRM. Water included in rent.',
      address: { street: 'Lumumba Drive', city: 'Nairobi', state: 'Nairobi County', country: 'Kenya' },
      rentPerMonth: 12000,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: 'bedsitter',
      isAvailable: true,
      images: ['/apartmentimg.png'],
      features: ['Water included', 'Security guard', 'Wi-Fi ready'],
    },
    {
      landlord: landlord._id,
      title: '3-bedroom bungalow in Karen',
      description: 'Quiet bungalow on a half-acre plot with a garden, servant quarters and a gated compound.',
      address: { street: 'Dagoretti Road', city: 'Nairobi', state: 'Nairobi County', country: 'Kenya' },
      rentPerMonth: 120000,
      bedrooms: 3,
      bathrooms: 3,
      propertyType: 'house',
      isAvailable: true,
      images: ['/2bedroombungalow.png'],
      features: ['Garden', 'Servant quarters', 'Gated compound', 'Parking'],
    },
  ]);

  // An approved tenancy (with its Paybill account number) and a pending application.
  const tenancy = await RentalApplication.create({
    tenant: tenant._id,
    property: kilimani._id,
    landlord: landlord._id,
    message: 'Hello, I work in Upper Hill and would like to move in at the start of the month.',
    landlordMessage: 'Welcome! Keys are with the caretaker.',
    status: 'approved',
  });
  await assignAccountNumber(tenancy, kilimani, RentalApplication);

  await RentalApplication.create({
    tenant: tenant._id,
    property: roysambu._id,
    landlord: landlord._id,
    message: 'Is the bedsitter still available for my younger brother?',
    status: 'pending',
  });

  // Rent history: two paid months and the current month still due.
  const rent = kilimani.rentPerMonth;
  const base = { property: kilimani._id, tenant: tenant._id, landlord: landlord._id, amount: rent };
  await Payment.insertMany([
    { ...base, month: firstOfMonth(2), status: 'paid', amountPaid: rent, paidAt: firstOfMonth(2), notes: 'Paid via M-Pesa Paybill' },
    { ...base, month: firstOfMonth(1), status: 'paid', amountPaid: rent, paidAt: firstOfMonth(1), notes: 'Paid via M-Pesa Paybill' },
    { ...base, month: firstOfMonth(0), status: 'pending', amountPaid: 0 },
  ]);

  const maintenanceBase = { tenant: tenant._id, property: kilimani._id, landlord: landlord._id };
  await MaintenanceRequest.insertMany([
    { ...maintenanceBase, title: 'Kitchen sink is leaking', description: 'Water drips from the pipe under the sink.', priority: 'medium', status: 'open' },
    { ...maintenanceBase, title: 'Bedroom light not working', description: 'The main bedroom bulb holder sparks when switched on.', priority: 'high', status: 'resolved', landlordNote: 'Electrician replaced the holder.' },
  ]);

  console.log('[Demo] Demo data reset');
}

function startDemoMode() {
  if (!isDemoMode()) return;
  const run = () => resetDemoData().catch((err) => console.error('[Demo] Reset failed:', err.message));
  run();
  // Every night at 03:00 Nairobi time. On a host that sleeps when idle (like Render's free
  // tier) this may not fire, but the reset on startup covers it: the server restarts on wake.
  cron.schedule('0 3 * * *', run, { timezone: 'Africa/Nairobi' });
}

module.exports = { isDemoMode, startDemoMode, resetDemoData, SANDBOX_TEST_MSISDN, DEMO_ACCOUNTS, DEMO_PASSWORD };
