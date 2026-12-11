import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  HeadingLevel,
  PageOrientation,
  Header,
  Footer,
  PageNumber,
  ImageRun,
  BorderStyle,
  AlignmentType,
  VerticalAlign,
  PageBreak,
} from 'docx';
import { getLabels } from '../i18n/labels.js';
import { formatIndianDate } from '../../utils/date.js';

function humanStatus(val) {
  if (!val) return '';
  const map = {
    YES: 'Yes',
    NO: 'No',
    PENDING: 'Pending',
    NOT_PROVIDED: 'Not provided',
    NOT_CONFIRMED: 'Not confirmed',
    APPLICABLE: 'Applicable',
    NOT_APPLICABLE: 'N/A',
    SALE: 'Sale',
    DEVELOPMENT: 'Development',
    OTHERS: 'Others',
  };
  return map[val] || String(val);
}

const SOLID_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const TABLE_BORDERS = {
  top: SOLID_BORDER,
  bottom: SOLID_BORDER,
  left: SOLID_BORDER,
  right: SOLID_BORDER,
  insideHorizontal: SOLID_BORDER,
  insideVertical: SOLID_BORDER,
};
const BORDERLESS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function cell(
  text,
  {
    bold = false,
    widthPct = null,
    align = AlignmentType.LEFT,
    columnSpan = 1,
    rowSpan = 1,
    size = 18,
    borders = undefined,
    margins = { top: 60, bottom: 60, left: 100, right: 100 },
  } = {}
) {
  const lines = String(text ?? '').split('\n');
  return new TableCell({
    ...(widthPct ? { width: { size: widthPct, type: WidthType.PERCENTAGE } } : {}),
    ...(columnSpan > 1 ? { columnSpan } : {}),
    ...(rowSpan > 1 ? { rowSpan } : {}),
    ...(borders ? { borders } : {}),
    verticalAlign: VerticalAlign.TOP,
    margins,
    children: lines.map(
      (line) =>
        new Paragraph({
          alignment: align,
          spacing: { before: 0, after: 20 },
          children: [new TextRun({ text: line, bold, size, font: 'Arial' })],
        })
    ),
  });
}

function ruledParagraphs(lines = [], count = 4) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(
      new Paragraph({
        spacing: { before: 40, after: 40 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000' } },
        children: [new TextRun({ text: String(lines[i] || ' '), size: 18, font: 'Arial' })],
      })
    );
  }
  return out;
}

function buildPropertyDocSections(snapshotData, L, reportNumber, generatedAt, generatedByName) {
  const d = snapshotData;
  const primaryOwner = d.owners?.[0] || {};
  const extraOwners = (d.owners || []).slice(1);
  const parcels = d.parcels?.length ? d.parcels : [{}];

  const ownerLines = [
    primaryOwner.name && primaryOwner.name !== 'Not provided' ? primaryOwner.name : '',
    primaryOwner.mobile || '',
    primaryOwner.email || '',
    primaryOwner.address || '',
  ].filter(Boolean);

  const refLines = [
    d.reference?.name && d.reference.name !== 'Not provided' ? d.reference.name : '',
    d.reference?.mobile || '',
    d.reference?.email || '',
    d.reference?.address || '',
  ].filter(Boolean);

  const otherIssuesText = [
    d.otherIssuesStatus && d.otherIssuesStatus !== 'NOT_PROVIDED' ? humanStatus(d.otherIssuesStatus) : '',
    d.otherIssues && d.otherIssues !== 'Not provided' ? d.otherIssues : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const children = [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: BORDERLESS,
      rows: [
        new TableRow({
          children: [
            cell(d.propertyNumber || '', { widthPct: 28, size: 16 }),
            cell(L.firmTitle, { bold: true, widthPct: 44, align: AlignmentType.CENTER, size: 24 }),
            cell(`${L.date} : ${d.propertyDate || ''}`, {
              bold: true,
              widthPct: 28,
              align: AlignmentType.RIGHT,
              size: 18,
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 40, after: 40 }, text: '' }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 60, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: L.ownerBlock, bold: true, size: 18, font: 'Arial' })],
                }),
                ...ruledParagraphs(ownerLines, 4),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 60, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: L.referenceBlock, bold: true, size: 18, font: 'Arial' })],
                }),
                ...ruledParagraphs(refLines, 4),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 40, after: 40 }, text: '' }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            cell(L.propertyDetails, { bold: true, widthPct: 22, align: AlignmentType.CENTER }),
            cell(L.extent, { bold: true, widthPct: 15, align: AlignmentType.CENTER }),
            cell(L.surveyNo, { bold: true, widthPct: 14, align: AlignmentType.CENTER }),
            cell(L.village, { bold: true, widthPct: 17, align: AlignmentType.CENTER }),
            cell(L.mandal, { bold: true, widthPct: 16, align: AlignmentType.CENTER }),
            cell(L.district, { bold: true, widthPct: 16, align: AlignmentType.CENTER }),
          ],
        }),
        ...parcels.map(
          (p) =>
            new TableRow({
              children: [
                cell(p.propertyDetails || '', { widthPct: 22 }),
                cell(p.extent === 'Not provided' ? '' : p.extent || '', { widthPct: 15 }),
                cell(p.surveyNumber || '', { widthPct: 14 }),
                cell(p.village || '', { widthPct: 17 }),
                cell(p.mandal || '', { widthPct: 16 }),
                cell(p.district || '', { widthPct: 16 }),
              ],
            })
        ),
        new TableRow({
          children: [
            cell(L.title, { bold: true, widthPct: 22, align: AlignmentType.CENTER }),
            cell(d.titleDetails === 'Not provided' ? '' : d.titleDetails || '', { columnSpan: 5 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.saleDevOthers, { bold: true, widthPct: 22 }),
            cell(d.transactionType === 'Not provided' ? '' : humanStatus(d.transactionType), { widthPct: 15 }),
            new TableCell({
              columnSpan: 4,
              rowSpan: 8,
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  spacing: { after: 60 },
                  children: [new TextRun({ text: L.generalNotes, bold: true, size: 18, font: 'Arial' })],
                }),
                ...(d.generalNotes || '').split('\n').map(
                  (line) =>
                    new Paragraph({
                      children: [new TextRun({ text: line, size: 18, font: 'Arial' })],
                    })
                ),
              ],
            }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.natureOfLandUse, { bold: true, widthPct: 22 }),
            cell(d.landUse === 'Not provided' ? '' : d.landUse || '', { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.thirdPartyAgreements, { bold: true, widthPct: 22 }),
            cell(humanStatus(d.thirdPartyAgreements?.status), { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.courtCases, { bold: true, widthPct: 22 }),
            cell(humanStatus(d.courtCases?.status), { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.ownerRate, { bold: true, widthPct: 22 }),
            cell(d.valuations?.ownerRate === 'Not provided' ? '' : d.valuations?.ownerRate || '', { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.cardValue, { bold: true, widthPct: 22 }),
            cell(d.valuations?.cardValue === 'Not provided' ? '' : d.valuations?.cardValue || '', { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.marketValue, { bold: true, widthPct: 22 }),
            cell(d.valuations?.marketValue === 'Not provided' ? '' : d.valuations?.marketValue || '', { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(L.anyOtherIssues, { bold: true, widthPct: 22 }),
            cell(otherIssuesText, { widthPct: 15 }),
          ],
        }),
        new TableRow({
          children: [
            cell(
              d.landmark && d.landmark !== 'Not provided'
                ? `${L.landmark} : ${d.landmark}`
                : L.landmark,
              { bold: true, columnSpan: 6 }
            ),
          ],
        }),
      ],
    }),
  ];

  if (
    extraOwners.length > 0 ||
    d.thirdPartyAgreements?.entries?.length > 0 ||
    d.courtCases?.entries?.length > 0 ||
    d.photos?.length > 0
  ) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    if (extraOwners.length > 0) {
      children.push(
        new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Additional Owners' }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: TABLE_BORDERS,
          rows: [
            new TableRow({
              children: [
                cell('Name', { bold: true }),
                cell('Mobile', { bold: true }),
                cell('Email', { bold: true }),
                cell('Address', { bold: true }),
              ],
            }),
            ...extraOwners.map(
              (o) =>
                new TableRow({
                  children: [cell(o.name), cell(o.mobile), cell(o.email), cell(o.address)],
                })
            ),
          ],
        }),
        new Paragraph({ text: '' })
      );
    }
    if (d.photos?.length > 0) {
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Property Photographs' }));
      for (const ph of d.photos) {
        try {
          const base64 = ph.dataUri.split(',')[1];
          if (base64) {
            children.push(
              new Paragraph({
                children: [
                  new ImageRun({
                    data: Buffer.from(base64, 'base64'),
                    transformation: { width: 320, height: 210 },
                  }),
                ],
              }),
              new Paragraph({ children: [new TextRun({ text: ph.caption || '', italics: true, size: 18 })] })
            );
          }
        } catch {
          // Ignore broken image bytes gracefully
        }
      }
    }
  }

  children.push(
    new Paragraph({ spacing: { before: 80 }, text: '' }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${L.disclaimer} | ${reportNumber} | Generated: ${formatIndianDate(generatedAt, { includeTime: true })} by ${generatedByName}`,
          size: 16,
          italics: true,
        }),
      ],
    })
  );

  return children;
}

function buildProposalDocSections(snapshotData, L, reportNumber, generatedAt, generatedByName) {
  const d = snapshotData;

  const kycDefaults = [
    { partyRole: 'APPLICANT', partyLabel: 'Applicant' },
    { partyRole: 'CO_APPLICANT', partyLabel: 'Co-applicant' },
    { partyRole: 'FIRM_COMPANY', partyLabel: 'Firm / company' },
  ];
  const kycList = d.kycRecords?.length ? d.kycRecords : kycDefaults;
  const kycTotalRows = Math.max(4, kycList.length);
  const kycRows = [];
  for (let i = 0; i < kycTotalRows; i++) {
    const k = kycList[i];
    if (k) {
      const panText =
        k.panStatus && k.panStatus !== 'NOT_PROVIDED'
          ? `${humanStatus(k.panStatus)}${k.panMasked ? ` (${k.panMasked})` : ''}`
          : '';
      const aadhaarText =
        k.partyRole === 'FIRM_COMPANY'
          ? ''
          : k.aadhaarStatus && k.aadhaarStatus !== 'NOT_PROVIDED'
            ? `${humanStatus(k.aadhaarStatus)}${k.aadhaarMasked ? ` (${k.aadhaarMasked})` : ''}`
            : '';
      kycRows.push(
        new TableRow({
          children: [
            cell(`${i + 1}.`, { align: AlignmentType.CENTER, widthPct: 11 }),
            cell(k.partyLabel, { widthPct: 31 }),
            cell(panText, { widthPct: 29 }),
            cell(aadhaarText, { widthPct: 29 }),
          ],
        })
      );
    } else {
      kycRows.push(
        new TableRow({
          children: [
            cell(' ', { widthPct: 11 }),
            cell(' ', { widthPct: 31 }),
            cell(' ', { widthPct: 29 }),
            cell(' ', { widthPct: 29 }),
          ],
        })
      );
    }
  }

  const itrYearsRaw = [...new Set((d.itrRecords || []).map((r) => r.yearLabel).filter(Boolean))];
  const itrYears = itrYearsRaw.length > 0 ? itrYearsRaw : ['2026-27', '2025-26', '2024-25'];
  const itrParties = [];
  const seenParty = new Set();
  for (const r of d.itrRecords || []) {
    const key = `${r.partyRole}::${r.partyLabel}`;
    if (!seenParty.has(key)) {
      seenParty.add(key);
      itrParties.push({ partyRole: r.partyRole, partyLabel: r.partyLabel });
    }
  }
  const itrPartyRows = itrParties.length > 0 ? itrParties : kycDefaults;
  const itrTotalRows = Math.max(4, itrPartyRows.length);
  const itrColWidth = Math.floor(60 / itrYears.length);

  const itrRows = [];
  for (let i = 0; i < itrTotalRows; i++) {
    const p = itrPartyRows[i];
    if (p) {
      itrRows.push(
        new TableRow({
          children: [
            cell(`${i + 1}.`, { align: AlignmentType.CENTER, widthPct: 11 }),
            cell(p.partyLabel, { widthPct: 29 }),
            ...itrYears.map((yr) => {
              const match = (d.itrRecords || []).find(
                (r) => r.partyRole === p.partyRole && r.partyLabel === p.partyLabel && r.yearLabel === yr
              );
              const st = match?.status && match.status !== 'NOT_PROVIDED' ? humanStatus(match.status) : '';
              return cell(st, { widthPct: itrColWidth });
            }),
          ],
        })
      );
    } else {
      itrRows.push(
        new TableRow({
          children: [
            cell(' ', { widthPct: 11 }),
            cell(' ', { widthPct: 29 }),
            ...itrYears.map(() => cell(' ', { widthPct: itrColWidth })),
          ],
        })
      );
    }
  }

  const loanList = d.existingLoans || [];
  const loanTotalRows = Math.max(4, loanList.length);
  const loanRows = [];
  for (let i = 0; i < loanTotalRows; i++) {
    const l = loanList[i];
    if (l) {
      loanRows.push(
        new TableRow({
          children: [
            cell(l.loanNature || '', { widthPct: 20 }),
            cell(l.loanAmount === 'Not provided' ? '' : l.loanAmount || '', { widthPct: 22 }),
            cell(l.emi === 'To be confirmed by lender' ? 'TBC' : l.emi || '', { widthPct: 16 }),
            cell(l.bankName === 'Not specified' ? '' : l.bankName || '', { widthPct: 20 }),
            cell(l.remarks || '', { widthPct: 22 }),
          ],
        })
      );
    } else {
      loanRows.push(
        new TableRow({
          children: [
            cell(' ', { widthPct: 20 }),
            cell(' ', { widthPct: 22 }),
            cell(' ', { widthPct: 16 }),
            cell(' ', { widthPct: 20 }),
            cell(' ', { widthPct: 22 }),
          ],
        })
      );
    }
  }

  const borrowerName = d.borrower?.name && d.borrower.name !== 'Not provided' ? d.borrower.name : '';
  const refName = d.reference?.name && d.reference.name !== 'Not provided' ? d.reference.name : '';
  const loanSummary = [
    d.loanTypeLabel && d.loanTypeLabel !== 'Not specified' ? d.loanTypeLabel : '',
    d.bankName && d.bankName !== 'Not specified' ? `Bank: ${d.bankName}` : '',
    d.borrowerTypeLabel && d.borrowerTypeLabel !== 'Not specified' ? `Type: ${d.borrowerTypeLabel}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  const gstSummary = (d.gstRecords || [])
    .map((g) => {
      const parts = [];
      if (g.applicability && g.applicability !== 'NOT_CONFIRMED') parts.push(humanStatus(g.applicability));
      if (g.registrationStatus && g.registrationStatus !== 'NOT_PROVIDED') parts.push(humanStatus(g.registrationStatus));
      if (g.gstin) parts.push(`GSTIN: ${g.gstin}`);
      if (g.registeredBusinessName) parts.push(g.registeredBusinessName);
      if (g.remarks) parts.push(g.remarks);
      return parts.join(' | ');
    })
    .filter(Boolean)
    .join('; ');

  const propLines = (d.linkedProperties || []).map((p) =>
    [p.propertyNumber, p.description, p.parcelsSummary].filter(Boolean).join(' — ')
  );
  const cardValues = (d.linkedProperties || [])
    .map((p) => (p.cardValue && p.cardValue !== 'Not provided' ? `${p.propertyNumber}: ${p.cardValue}` : ''))
    .filter(Boolean)
    .join('; ');
  const marketValues = (d.linkedProperties || [])
    .map((p) => (p.marketValue && p.marketValue !== 'Not provided' ? `${p.propertyNumber}: ${p.marketValue}` : ''))
    .filter(Boolean)
    .join('; ');

  const hasNarrative = Boolean(d.promoterBorrowerDetails?.trim() || d.natureOfLoanNarrative?.trim());

  return [
    // PAGE 1 Header
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: BORDERLESS,
      rows: [
        new TableRow({
          children: [
            cell(`S.NO. : ${d.proposalNumber || ''}`, { bold: true, widthPct: 30, size: 18 }),
            cell(`${L.firmTitle}\nPROPOSAL DETAILS`, {
              bold: true,
              widthPct: 40,
              align: AlignmentType.CENTER,
              size: 22,
            }),
            cell(`DATE : ${d.proposalDate || ''}`, {
              bold: true,
              widthPct: 30,
              align: AlignmentType.RIGHT,
              size: 18,
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 40, after: 40 }, text: '' }),

    // PAGE 1 Main Outer Table
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: 'Borrower Name & Address :', bold: true, size: 18, font: 'Arial' })],
                }),
                ...ruledParagraphs([borrowerName, d.borrower?.address || ''], 2),
                new Paragraph({
                  spacing: { before: 40 },
                  children: [
                    new TextRun({ text: 'Mobile No. : ', bold: true, size: 18, font: 'Arial' }),
                    new TextRun({ text: d.borrower?.mobile || '', size: 18, font: 'Arial' }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 20 },
                  children: [
                    new TextRun({ text: 'Email Id : ', bold: true, size: 18, font: 'Arial' }),
                    new TextRun({ text: d.borrower?.email || '', size: 18, font: 'Arial' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: 'Reference Name & Address :', bold: true, size: 18, font: 'Arial' })],
                }),
                ...ruledParagraphs([refName, d.reference?.address || ''], 2),
                new Paragraph({
                  spacing: { before: 40 },
                  children: [
                    new TextRun({ text: 'Mobile No. : ', bold: true, size: 18, font: 'Arial' }),
                    new TextRun({ text: d.reference?.mobile || '', size: 18, font: 'Arial' }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 20 },
                  children: [
                    new TextRun({ text: 'Email Id : ', bold: true, size: 18, font: 'Arial' }),
                    new TextRun({ text: d.reference?.email || '', size: 18, font: 'Arial' }),
                  ],
                }),
              ],
            }),
          ],
        }),
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              children: [
                new Table({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: TABLE_BORDERS,
                  rows: [
                    new TableRow({
                      children: [
                        cell('S.NO.', { bold: true, widthPct: 11, align: AlignmentType.CENTER }),
                        cell('KYC', { bold: true, widthPct: 31, align: AlignmentType.CENTER }),
                        cell('PAN Card', { bold: true, widthPct: 29, align: AlignmentType.CENTER }),
                        cell('Aadhar Card', { bold: true, widthPct: 29, align: AlignmentType.CENTER }),
                      ],
                    }),
                    ...kycRows,
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              children: [
                new Table({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: TABLE_BORDERS,
                  rows: [
                    new TableRow({
                      children: [
                        cell('S.NO.', { bold: true, widthPct: 11, align: AlignmentType.CENTER }),
                        cell('ITR', { bold: true, widthPct: 29, align: AlignmentType.CENTER }),
                        ...itrYears.map((yr) =>
                          cell(yr, { bold: true, widthPct: itrColWidth, align: AlignmentType.CENTER })
                        ),
                      ],
                    }),
                    ...itrRows,
                  ],
                }),
              ],
            }),
          ],
        }),
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: 'Nature of Loan : ', bold: true, size: 18, font: 'Arial' }),
                    new TextRun({ text: loanSummary, size: 18, font: 'Arial' }),
                  ],
                }),
                ...ruledParagraphs([], 2),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: 'GST Details', bold: true, size: 18, font: 'Arial' }),
                    new TextRun({ text: gstSummary ? ` : ${gstSummary}` : '', size: 18, font: 'Arial' }),
                  ],
                }),
                ...ruledParagraphs([], 2),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 120, after: 40 },
      children: [
        new TextRun({ text: 'Notes : ', bold: true, size: 18, font: 'Arial' }),
        new TextRun({ text: d.notes || '', size: 18, font: 'Arial' }),
      ],
    }),

    // PAGE 2
    new Paragraph({ children: [new PageBreak()] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: TABLE_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 47, type: WidthType.PERCENTAGE },
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              children: [
                new Table({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: TABLE_BORDERS,
                  rows: [
                    new TableRow({
                      children: [
                        cell('Nature of loan', { bold: true, widthPct: 20 }),
                        cell('Loan amount', { bold: true, widthPct: 22 }),
                        cell('EMI', { bold: true, widthPct: 16 }),
                        cell('Bank', { bold: true, widthPct: 20 }),
                        cell('Remarks', { bold: true, widthPct: 22 }),
                      ],
                    }),
                    ...loanRows,
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 53, type: WidthType.PERCENTAGE },
              margins: { top: 80, bottom: 80, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: 'Property Details :', bold: true, size: 18, font: 'Arial' })],
                }),
                ...ruledParagraphs(propLines, Math.max(3, propLines.length)),
              ],
            }),
          ],
        }),
        new TableRow({
          children: [
            cell(
              `Loan amount required :\n${d.requestedLoanAmount === 'Not provided' ? '' : d.requestedLoanAmount || ''}`,
              { bold: true, widthPct: 47 }
            ),
            cell(
              `Card Value : ${cardValues}\nMarket Value : ${marketValues}`,
              { bold: true, widthPct: 53 }
            ),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 160, after: 80 }, text: '' }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: BORDERLESS,
      rows: [
        new TableRow({
          children: [
            cell('DETAILS OF THE PROMOTER / BORROWER', { bold: true, widthPct: 50, align: AlignmentType.CENTER }),
            cell('NATURE OF THE LOAN', { bold: true, widthPct: 50, align: AlignmentType.CENTER }),
          ],
        }),
      ],
    }),
    ...(hasNarrative
      ? [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: TABLE_BORDERS,
            rows: [
              new TableRow({
                children: [
                  cell(d.promoterBorrowerDetails || '—', { widthPct: 50 }),
                  cell(d.natureOfLoanNarrative || '—', { widthPct: 50 }),
                ],
              }),
            ],
          }),
        ]
      : ruledParagraphs([], 5)),
    new Paragraph({ spacing: { before: 100 }, text: '' }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${L.disclaimer} | ${reportNumber} | Generated: ${formatIndianDate(generatedAt, { includeTime: true })} by ${generatedByName}`,
          size: 16,
          italics: true,
        }),
      ],
    }),
  ];
}

export async function generateWordBuffer({
  snapshotData,
  templateCode,
  orientation = 'landscape',
  language = 'en',
  reportNumber,
  generatedAt,
  generatedByName,
}) {
  const L = getLabels(language);
  const children =
    snapshotData.resourceType === 'PROPERTY'
      ? buildPropertyDocSections(snapshotData, L, reportNumber, generatedAt, generatedByName)
      : buildProposalDocSections(snapshotData, L, reportNumber, generatedAt, generatedByName);

  const isLandscape =
    templateCode === 'PROV_PROPERTY_FORM' ||
    templateCode === 'PROV_LOAN_PROPOSAL_FORM' ||
    orientation === 'landscape';

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: { top: 540, bottom: 540, left: 640, right: 640 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [new TextRun({ text: `${L.firmTitle} | ${L.portalSubtitle}`, size: 16 })],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: `${reportNumber} — Page `, size: 16 }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16 }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
