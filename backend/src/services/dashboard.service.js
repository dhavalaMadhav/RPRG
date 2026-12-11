import Decimal from 'decimal.js';
import {
  LoanProposal,
  Property,
  MediaFile,
  AuditLog,
} from '../models/index.js';
import {
  hasPermission,
  buildRecordScopeFilter,
} from '../security/permissions/rbac.js';
import {
  INFORMATION_STATUS,
  MEDIA_STATUS,
  PERMISSIONS,
} from '../constants/index.js';
import { decimalToString } from '../utils/decimal.js';

export async function getDashboardSummary(actor) {
  const canProposals = hasPermission(actor.permissions, PERMISSIONS.PROPOSALS_READ);
  const canProperties = hasPermission(actor.permissions, PERMISSIONS.PROPERTIES_READ);
  const scopeFilter = buildRecordScopeFilter(actor);
  const baseFilter = { deletedAt: null, ...scopeFilter };
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  let totalProposals = 0;
  let activeProposals = 0;
  let pendingDocumentsCount = 0;
  let totalRequestedLoanAmount = '0';
  let recentProposalsUpdated = 0;
  let recentProposals = [];

  if (canProposals) {
    const [
      propCount,
      actCount,
      pendingCount,
      recentUpdated,
      amountAgg,
      recList,
    ] = await Promise.all([
      LoanProposal.countDocuments(baseFilter),
      LoanProposal.countDocuments({ ...baseFilter, status: { $ne: 'Closed' }, recordStatus: 'ACTIVE' }),
      LoanProposal.countDocuments({
        ...baseFilter,
        'documentChecklist.status': {
          $in: [INFORMATION_STATUS.PENDING, INFORMATION_STATUS.NOT_PROVIDED],
        },
      }),
      LoanProposal.countDocuments({ ...baseFilter, updatedAt: { $gte: sevenDaysAgo } }),
      LoanProposal.aggregate([
        { $match: { ...baseFilter, requestedLoanAmount: { $ne: null } } },
        { $project: { requestedLoanAmount: 1 } },
      ]),
      LoanProposal.find(baseFilter)
        .sort({ updatedAt: -1 })
        .limit(5)
        .populate('borrowerPartyId', 'name mobile')
        .lean(),
    ]);

    totalProposals = propCount;
    activeProposals = actCount;
    pendingDocumentsCount = pendingCount;
    recentProposalsUpdated = recentUpdated;

    let sum = new Decimal(0);
    for (const row of amountAgg) {
      const s = decimalToString(row.requestedLoanAmount);
      if (s) sum = sum.plus(new Decimal(s));
    }
    totalRequestedLoanAmount = sum.toFixed();
    recentProposals = recList.map((p) => ({
      id: String(p._id),
      proposalNumber: p.proposalNumber,
      borrowerName: p.borrowerPartyId?.name || 'Not provided',
      loanTypeLabel: p.loanTypeLabel || 'Not specified',
      requestedLoanAmount: decimalToString(p.requestedLoanAmount),
      status: p.status,
      updatedAt: p.updatedAt,
    }));
  }

  let totalProperties = 0;
  let recentPropertiesUpdated = 0;
  let recentProperties = [];

  if (canProperties) {
    const [pCount, pRecentCount, pList] = await Promise.all([
      Property.countDocuments(baseFilter),
      Property.countDocuments({ ...baseFilter, updatedAt: { $gte: sevenDaysAgo } }),
      Property.find(baseFilter)
        .sort({ updatedAt: -1 })
        .limit(5)
        .populate('owners.partyId', 'name')
        .lean(),
    ]);
    totalProperties = pCount;
    recentPropertiesUpdated = pRecentCount;
    recentProperties = pList.map((prop) => {
      const firstParcel = prop.parcels?.[0] || {};
      const locationStr = [firstParcel.villageName, firstParcel.mandalName, firstParcel.districtName]
        .filter(Boolean)
        .join(', ');
      return {
        id: String(prop._id),
        propertyNumber: prop.propertyNumber,
        ownerNames: (prop.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ') || 'Not provided',
        location: locationStr || prop.landmark || 'Location not specified',
        extent: firstParcel.extent ? `${decimalToString(firstParcel.extent)} ${firstParcel.extentUnit}` : 'Not provided',
        marketValue: decimalToString(prop.valuations?.marketValue?.amount),
        updatedAt: prop.updatedAt,
      };
    });
  }

  return {
    metrics: {
      totalProposals,
      registeredProperties: totalProperties,
      activeProposals,
      pendingDocuments: pendingDocumentsCount,
      totalRequestedLoanAmount,
      recentlyUpdatedRecords: recentProposalsUpdated + recentPropertiesUpdated,
    },
    recentProposals,
    recentProperties,
  };
}

export async function getDashboardTrends(actor) {
  const canProposals = hasPermission(actor.permissions, PERMISSIONS.PROPOSALS_READ);
  const scopeFilter = buildRecordScopeFilter(actor);
  const baseFilter = { deletedAt: null, ...scopeFilter };

  if (!canProposals) {
    return {
      monthlyProposals: [],
      statusDistribution: [],
      documentCompletion: [],
    };
  }

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);
  sixMonthsAgo.setHours(0, 0, 0, 0);

  const [monthlyRaw, statusRaw, docsRaw] = await Promise.all([
    LoanProposal.aggregate([
      { $match: { ...baseFilter, createdAt: { $gte: sixMonthsAgo } } },
      {
        $group: {
          _id: {
            year: { $year: { date: '$createdAt', timezone: 'Asia/Kolkata' } },
            month: { $month: { date: '$createdAt', timezone: 'Asia/Kolkata' } },
          },
          count: { $sum: 1 },
          amounts: { $push: '$requestedLoanAmount' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    LoanProposal.aggregate([
      { $match: baseFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    LoanProposal.aggregate([
      { $match: baseFilter },
      { $unwind: { path: '$documentChecklist', preserveNullAndEmptyArrays: false } },
      { $group: { _id: '$documentChecklist.status', count: { $sum: 1 } } },
    ]),
  ]);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyProposals = monthlyRaw.map((m) => {
    let totalReq = new Decimal(0);
    for (const a of m.amounts || []) {
      const s = decimalToString(a);
      if (s) totalReq = totalReq.plus(new Decimal(s));
    }
    return {
      label: `${monthNames[m._id.month - 1]} ${m._id.year}`,
      count: m.count,
      requestedAmountCrores: Number(totalReq.div(10000000).toFixed(2)),
    };
  });

  const statusDistribution = statusRaw.map((s) => ({
    status: s._id || 'Unspecified',
    count: s.count,
  }));

  const documentCompletion = docsRaw.map((d) => ({
    status: d._id,
    count: d.count,
  }));

  return {
    monthlyProposals,
    statusDistribution,
    documentCompletion,
  };
}

export async function getDashboardAttention(actor) {
  const canProposals = hasPermission(actor.permissions, PERMISSIONS.PROPOSALS_READ);
  const canProperties = hasPermission(actor.permissions, PERMISSIONS.PROPERTIES_READ);
  const scopeFilter = buildRecordScopeFilter(actor);
  const baseFilter = { deletedAt: null, ...scopeFilter };

  const items = [];

  if (canProposals) {
    const pendingProposals = await LoanProposal.find({
      ...baseFilter,
      $or: [
        { recordStatus: 'DRAFT' },
        { 'documentChecklist.status': { $in: [INFORMATION_STATUS.PENDING, INFORMATION_STATUS.NOT_PROVIDED] } },
      ],
    })
      .sort({ updatedAt: -1 })
      .limit(6)
      .populate('borrowerPartyId', 'name')
      .lean();

    for (const p of pendingProposals) {
      items.push({
        type: 'PROPOSAL',
        id: String(p._id),
        reference: p.proposalNumber,
        title: p.borrowerPartyId?.name || 'Draft Proposal',
        reason:
          p.recordStatus === 'DRAFT'
            ? 'Proposal saved as draft — incomplete information'
            : 'Pending or unprovided checklist documents',
        route: `/proposals/${p._id}`,
      });
    }
  }

  if (canProperties) {
    const draftProps = await Property.find({
      ...baseFilter,
      $or: [
        { recordStatus: 'DRAFT' },
        { 'thirdPartyAgreements.status': INFORMATION_STATUS.PENDING },
        { 'courtCases.status': INFORMATION_STATUS.PENDING },
      ],
    })
      .sort({ updatedAt: -1 })
      .limit(5)
      .lean();

    for (const prop of draftProps) {
      items.push({
        type: 'PROPERTY',
        id: String(prop._id),
        reference: prop.propertyNumber,
        title: prop.description || prop.propertyNumber,
        reason:
          prop.recordStatus === 'DRAFT'
            ? 'Property saved as draft'
            : 'Pending third-party agreement or court case status',
        route: `/properties/${prop._id}`,
      });
    }

    const failedUploads = await MediaFile.find({
      status: { $in: [MEDIA_STATUS.FAILED, MEDIA_STATUS.INFECTED] },
      deletedAt: null,
    })
      .sort({ updatedAt: -1 })
      .limit(4)
      .lean();

    for (const f of failedUploads) {
      items.push({
        type: 'MEDIA',
        id: String(f.resourceId),
        reference: f.originalFileName,
        title: `Upload ${f.status}`,
        reason: f.failureReason || `File flagged as ${f.status}`,
        route: f.resourceType === 'PROPERTY' ? `/properties/${f.resourceId}` : `/proposals/${f.resourceId}`,
      });
    }
  }

  return items.slice(0, 12);
}

export async function getDashboardActivity(actor) {
  const canAudit = hasPermission(actor.permissions, PERMISSIONS.AUDIT_READ);
  const filter = canAudit ? {} : { actorId: actor.id };

  const logs = await AuditLog.find(filter)
    .sort({ timestamp: -1 })
    .limit(12)
    .select('actorName actorRole action resourceType resourceNumber description result timestamp')
    .lean();

  return logs.map((l) => ({
    id: String(l._id),
    actorName: l.actorName || 'System',
    actorRole: l.actorRole,
    action: l.action,
    resourceType: l.resourceType,
    resourceNumber: l.resourceNumber,
    description: l.description,
    result: l.result,
    timestamp: l.timestamp,
  }));
}
