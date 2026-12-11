import { loadEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/database/connection.js';
import { User, Location, MasterData, LoanProposal, Property } from '../src/models/index.js';
import { ensureSystemDefaults } from '../src/services/master.service.js';
import { createProperty } from '../src/services/property.service.js';
import { createProposal, linkPropertyToProposal } from '../src/services/proposal.service.js';
import { hashPassword } from '../src/security/authentication/password.js';
import {
  INFORMATION_STATUS,
  LOCATION_LEVELS,
  MASTER_CATEGORIES,
  PARTY_ROLES,
  ROLES,
  TRANSACTION_TYPES,
} from '../src/constants/index.js';

const FICTIONAL_NAMES = [
  'Srikanth Reddy',
  'Madhavi Reddi',
  'Venkatesh Rao',
  'Anitha Choudhary',
  'Ramesh Goud',
  'Lakshmi Narayana',
  'Praveen Kumar',
  'Sujatha Devi',
  'Karthik Varma',
  'Padmavathi Sharma',
  'Nagarjuna Naidu',
  'Swapna Kulkarni',
];

async function main() {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to run seed-dev in production environment.');
    process.exit(1);
  }

  await connectDatabase();
  await ensureSystemDefaults();

  const existingProps = await Property.countDocuments();
  if (existingProps >= 30) {
    console.log('Development seed data already appears populated. Skipping.');
    await disconnectDatabase();
    return;
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'RprgDev@2026!';
  const passwordHash = await hashPassword(demoPassword);

  const staffProfiles = [
    { fullName: 'Arvind Deshmukh', email: 'admin.demo@rprg-demo.local', role: ROLES.SUPER_ADMIN },
    { fullName: 'Kavitha Rao', email: 'editor1@rprg-demo.local', role: ROLES.EDITOR },
    { fullName: 'Sandeep Reddy', email: 'editor2@rprg-demo.local', role: ROLES.EDITOR },
    { fullName: 'Deepika Sharma', email: 'editor3@rprg-demo.local', role: ROLES.EDITOR },
    { fullName: 'Mahesh Babu', email: 'editor4@rprg-demo.local', role: ROLES.EDITOR },
    { fullName: 'Divya Nair', email: 'viewer1@rprg-demo.local', role: ROLES.VIEWER },
    { fullName: 'Harish Verma', email: 'viewer2@rprg-demo.local', role: ROLES.VIEWER },
    { fullName: 'Priya Menon', email: 'viewer3@rprg-demo.local', role: ROLES.VIEWER },
  ];

  const users = [];
  for (const s of staffProfiles) {
    let u = await User.findOne({ normalizedEmail: s.email });
    if (!u) {
      u = await User.create({
        fullName: s.fullName,
        email: s.email,
        normalizedEmail: s.email,
        mobile: `98480${String(10000 + users.length)}`,
        role: s.role,
        passwordHash,
        isActive: true,
        isActivated: true,
        mfaEnrolled: false,
      });
    }
    users.push(u);
  }

  const actor = {
    id: String(users[1]._id),
    fullName: users[1].fullName,
    role: users[1].role,
  };

  const villages = await Location.find({ level: LOCATION_LEVELS.VILLAGE }).lean();
  const propTypes = await MasterData.find({ category: MASTER_CATEGORIES.PROPERTY_TYPE }).lean();
  const landUses = await MasterData.find({ category: MASTER_CATEGORIES.LAND_USE }).lean();
  const loanTypes = await MasterData.find({ category: MASTER_CATEGORIES.LOAN_TYPE }).lean();
  const borrowerTypes = await MasterData.find({ category: MASTER_CATEGORIES.BORROWER_TYPE }).lean();
  const banks = await MasterData.find({ category: MASTER_CATEGORIES.BANK }).lean();

  const createdProperties = [];
  for (let i = 0; i < 40; i++) {
    const v = villages[i % villages.length];
    const ownerName = FICTIONAL_NAMES[i % FICTIONAL_NAMES.length];
    const secondOwner = FICTIONAL_NAMES[(i + 3) % FICTIONAL_NAMES.length];
    const pType = propTypes[i % propTypes.length];
    const lUse = landUses[i % landUses.length];

    const prop = await createProperty(
      {
        propertyDate: new Date(Date.now() - i * 86400000).toISOString(),
        description: `Fictional Sample Parcel ${i + 1} — ${v?.name || 'Hyderabad'}`,
        propertyTypeId: pType ? String(pType._id) : null,
        owners: [
          {
            name: ownerName,
            mobile: `98490${String(10000 + i)}`,
            email: `owner${i + 1}@example.invalid`,
            fullAddressText: `Plot ${i + 10}, ${v?.name || 'Hyderabad'}, Telangana`,
          },
          ...(i % 3 === 0
            ? [
                {
                  name: secondOwner,
                  mobile: `98491${String(10000 + i)}`,
                  email: `coowner${i + 1}@example.invalid`,
                  fullAddressText: `Road No. 4, Jubilee Hills, Hyderabad`,
                },
              ]
            : []),
        ],
        reference: {
          name: `Ref ${FICTIONAL_NAMES[(i + 5) % FICTIONAL_NAMES.length]}`,
          mobile: `97000${String(10000 + i)}`,
          fullAddressText: 'Somajiguda, Hyderabad',
        },
        parcels: [
          {
            propertyDetails: `Parcel A — ${pType?.label || 'Land'}`,
            extent: String((1.25 + (i % 5) * 0.5).toFixed(2)),
            extentUnit: 'ACRES',
            surveyNumber: `${100 + i}/${(i % 4) + 1}A`,
            stateId: v?.stateId ? String(v.stateId) : null,
            districtId: v?.districtId ? String(v.districtId) : null,
            mandalId: v?.mandalId ? String(v.mandalId) : null,
            villageId: v?._id ? String(v._id) : null,
          },
        ],
        titleDetails: 'Sale deed and link documents recorded for informational review.',
        transactionType: Object.values(TRANSACTION_TYPES)[i % 3],
        landUseId: lUse ? String(lUse._id) : null,
        thirdPartyAgreements: { status: i % 4 === 0 ? INFORMATION_STATUS.YES : INFORMATION_STATUS.NO, entries: [] },
        courtCases: { status: i % 5 === 0 ? INFORMATION_STATUS.PENDING : INFORMATION_STATUS.NO, entries: [] },
        valuations: {
          ownerRate: { amount: String((15000000 + i * 500000)), basis: 'TOTAL' },
          cardValue: { amount: String((11000000 + i * 350000)), basis: 'TOTAL' },
          marketValue: { amount: String((14500000 + i * 450000)), basis: 'TOTAL' },
        },
        otherIssuesStatus: INFORMATION_STATUS.NO,
        generalNotes: `Sample development property record #${i + 1}. Fictional data only.`,
        landmark: `Near Main Junction, ${v?.name || 'Hyderabad'}`,
        location: {
          type: 'Point',
          coordinates: [78.38 + (i % 10) * 0.015, 17.36 + (i % 8) * 0.015],
        },
      },
      actor,
      null
    );
    createdProperties.push(prop);
  }

  const statuses = ['Information Collection', 'Documents Pending', 'Information Complete', 'Draft', 'Closed'];
  const createdProposals = [];
  for (let i = 0; i < 30; i++) {
    const bName = FICTIONAL_NAMES[(i + 1) % FICTIONAL_NAMES.length];
    const bType = borrowerTypes[i % borrowerTypes.length];
    const lType = loanTypes[i % loanTypes.length];
    const bank = banks[i % banks.length];

    const proposal = await createProposal(
      {
        proposalDate: new Date(Date.now() - i * 86400000 * 2).toISOString(),
        borrower: {
          name: `${bName} Enterprises`,
          mobile: `99890${String(10000 + i)}`,
          email: `borrower${i + 1}@example.invalid`,
          fullAddressText: `Suite ${i + 1}, Madhapur, Hyderabad, Telangana`,
        },
        reference: {
          name: `Ref ${FICTIONAL_NAMES[(i + 7) % FICTIONAL_NAMES.length]}`,
          mobile: `96660${String(10000 + i)}`,
          fullAddressText: 'Banjara Hills, Hyderabad',
        },
        borrowerTypeId: bType ? String(bType._id) : null,
        additionalParties: [
          {
            role: PARTY_ROLES.CO_APPLICANT,
            name: FICTIONAL_NAMES[(i + 4) % FICTIONAL_NAMES.length],
            mobile: `98850${String(10000 + i)}`,
          },
        ],
        kycRecords: [
          {
            partyRole: PARTY_ROLES.APPLICANT,
            partyLabel: 'Applicant',
            panStatus: INFORMATION_STATUS.YES,
            panNumber: `ABCDE${String(1000 + i)}F`, // Fictional sample format only
            aadhaarStatus: INFORMATION_STATUS.YES,
            aadhaarNumber: String(1000 + i),
          },
          {
            partyRole: PARTY_ROLES.CO_APPLICANT,
            partyLabel: 'Co-Applicant',
            panStatus: INFORMATION_STATUS.PENDING,
            aadhaarStatus: INFORMATION_STATUS.NOT_PROVIDED,
          },
        ],
        itrRecords: [
          { partyRole: PARTY_ROLES.APPLICANT, partyLabel: 'Applicant', yearLabel: '2026-27', status: INFORMATION_STATUS.PENDING },
          { partyRole: PARTY_ROLES.APPLICANT, partyLabel: 'Applicant', yearLabel: '2025-26', status: INFORMATION_STATUS.YES },
          { partyRole: PARTY_ROLES.APPLICANT, partyLabel: 'Applicant', yearLabel: '2024-25', status: INFORMATION_STATUS.YES },
        ],
        gstRecords: [
          {
            applicability: 'APPLICABLE',
            registrationStatus: INFORMATION_STATUS.YES,
            gstin: `36ABCDE${String(1000 + i)}F1Z5`,
            registeredBusinessName: `${bName} Enterprises`,
          },
        ],
        loanTypeId: lType ? String(lType._id) : null,
        requestedLoanAmount: String((5000000 + i * 2500000)),
        bankId: bank ? String(bank._id) : null,
        existingLoans: [
          {
            loanNature: 'Working Capital CC',
            loanAmount: String(2500000 + i * 100000),
            emi: i % 2 === 0 ? String(45000 + i * 1000) : null,
            bankName: bank?.label || 'SBI',
            remarks: 'Existing facility recorded from applicant sheet',
          },
        ],
        promoterBorrowerDetails: `Fictional borrower background for ${bName} Enterprises operating in Hyderabad.`,
        natureOfLoanNarrative: `Requested funding for business expansion and project working capital (${lType?.label || 'Term Loan'}).`,
        notes: `Sample development loan proposal #${i + 1}.`,
        documentChecklist: [
          { categoryLabel: 'PAN Card Copy', applicableTo: 'Applicant', status: INFORMATION_STATUS.YES },
          { categoryLabel: 'Property Title / EC / ROR Documents', applicableTo: 'Linked Property', status: i % 2 === 0 ? INFORMATION_STATUS.YES : INFORMATION_STATUS.PENDING },
        ],
        status: statuses[i % statuses.length],
        recordStatus: statuses[i % statuses.length] === 'Draft' ? 'DRAFT' : 'ACTIVE',
      },
      actor,
      null
    );
    createdProposals.push(proposal);

    // Link 1 or 2 properties, ensuring some properties link to multiple proposals
    await linkPropertyToProposal(
      proposal.id,
      { propertyId: createdProperties[i % createdProperties.length].id },
      actor,
      null
    );
    if (i % 3 === 0) {
      await linkPropertyToProposal(
        proposal.id,
        { propertyId: createdProperties[(i + 5) % createdProperties.length].id },
        actor,
        null
      );
    }
  }

  console.log(
    `Seeded ${users.length} users, ${createdProperties.length} properties, and ${createdProposals.length} loan proposals (all fictional data).`
  );
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
