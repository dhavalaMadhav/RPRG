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
} from 'docx';
import { getLabels } from '../i18n/labels.js';
import { formatIndianDate } from '../../utils/date.js';

function cell(text, { bold = false, widthPct = null } = {}) {
  return new TableCell({
    ...(widthPct ? { width: { size: widthPct, type: WidthType.PERCENTAGE } } : {}),
    children: [
      new Paragraph({
        children: [new TextRun({ text: String(text ?? ''), bold, size: 20 })],
      }),
    ],
  });
}

function kvRow(label, value) {
  return new TableRow({
    children: [cell(label, { bold: true, widthPct: 30 }), cell(value, { widthPct: 70 })],
  });
}

function buildPropertyDocSections(snapshotData, L, reportNumber, generatedAt, generatedByName) {
  const d = snapshotData;
  const children = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: `${L.firmTitle} — ${d.propertyNumber}`, bold: true })],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `${L.date}: ${d.propertyDate}   |   Report: ${reportNumber}`, size: 20 }),
      ],
    }),
    new Paragraph({ text: '' }),
  ];

  // Owners & Reference Table
  const ownerSummary = (d.owners || [])
    .map((o) => [o.name, o.mobile, o.email, o.address].filter(Boolean).join(' | '))
    .join('\n');
  const refSummary = [d.reference?.name, d.reference?.mobile, d.reference?.email, d.reference?.address]
    .filter(Boolean)
    .join(' | ');

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [cell(L.ownerBlock, { bold: true, widthPct: 50 }), cell(L.referenceBlock, { bold: true, widthPct: 50 })],
        }),
        new TableRow({
          children: [cell(ownerSummary || 'Not provided'), cell(refSummary || 'Not provided')],
        }),
      ],
    }),
    new Paragraph({ text: '' })
  );

  // Land & Survey Table
  const parcelHeader = new TableRow({
    children: [
      cell(L.propertyDetails, { bold: true }),
      cell(L.extent, { bold: true }),
      cell(L.surveyNo, { bold: true }),
      cell(L.village, { bold: true }),
      cell(L.mandal, { bold: true }),
      cell(L.district, { bold: true }),
    ],
  });
  const parcelRows = (d.parcels?.length ? d.parcels : [{}]).map(
    (p) =>
      new TableRow({
        children: [
          cell(p.propertyDetails),
          cell(p.extent),
          cell(p.surveyNumber),
          cell(p.village),
          cell(p.mandal),
          cell(p.district),
        ],
      })
  );

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [parcelHeader, ...parcelRows],
    }),
    new Paragraph({ text: '' })
  );

  // Details & Valuation Table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        kvRow(L.title, d.titleDetails),
        kvRow(L.saleDevOthers, d.transactionType),
        kvRow(L.natureOfLandUse, d.landUse),
        kvRow(L.thirdPartyAgreements, d.thirdPartyAgreements?.status),
        kvRow(L.courtCases, d.courtCases?.status),
        kvRow(L.ownerRate, d.valuations?.ownerRate),
        kvRow(L.cardValue, d.valuations?.cardValue),
        kvRow(L.marketValue, d.valuations?.marketValue),
        kvRow(L.anyOtherIssues, `${d.otherIssuesStatus} — ${d.otherIssues}`),
        kvRow(L.generalNotes, d.generalNotes || '—'),
        kvRow(L.landmark, d.landmark),
      ],
    })
  );

  if (d.photos?.length > 0) {
    children.push(new Paragraph({ text: '' }), new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Property Photographs' }));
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

  children.push(
    new Paragraph({ text: '' }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${L.disclaimer} | Generated: ${formatIndianDate(generatedAt, { includeTime: true })} by ${generatedByName}`,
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
  const children = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: `${L.firmTitle} — ${d.proposalNumber}`, bold: true })],
    }),
    new Paragraph({
      children: [new TextRun({ text: `${L.date}: ${d.proposalDate}   |   Report: ${reportNumber}`, size: 20 })],
    }),
    new Paragraph({
      children: [new TextRun({ text: L.provisionalProposalNotice, italics: true, size: 18 })],
    }),
    new Paragraph({ text: '' }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        kvRow(L.sno, d.proposalNumber),
        kvRow(L.date, d.proposalDate),
        kvRow('Status / Borrower Type', `${d.status} | ${d.borrowerTypeLabel}`),
        kvRow(L.borrowerDetails, [d.borrower?.name, d.borrower?.address].filter(Boolean).join(' — ')),
        kvRow(L.contactDetails, [d.borrower?.mobile, d.borrower?.email].filter(Boolean).join(' | ')),
        kvRow(L.referenceDetails, [d.reference?.name, d.reference?.mobile, d.reference?.address].filter(Boolean).join(' | ')),
        kvRow(L.natureOfLoan, `${d.loanTypeLabel} | ${d.bankName}`),
        kvRow(L.loanAmountRequired, d.requestedLoanAmount),
        kvRow(L.gstDetails, (d.gstRecords || []).map((g) => `${g.applicability} / ${g.registrationStatus} ${g.gstin}`).join('; ') || 'Not provided'),
        kvRow(L.notes, d.notes || '—'),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: L.kycSection }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [cell('Party', { bold: true }), cell('PAN', { bold: true }), cell('Aadhaar', { bold: true }), cell('Remarks', { bold: true })],
        }),
        ...(d.kycRecords || []).map(
          (k) =>
            new TableRow({
              children: [
                cell(k.partyLabel),
                cell(`${k.panStatus} ${k.panMasked || ''}`),
                cell(`${k.aadhaarStatus} ${k.aadhaarMasked || ''}`),
                cell([k.panRemarks, k.aadhaarRemarks].filter(Boolean).join('; ') || '—'),
              ],
            })
        ),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: L.itrSection }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [cell('Party', { bold: true }), cell('Year', { bold: true }), cell('Status', { bold: true }), cell('Remarks', { bold: true })],
        }),
        ...(d.itrRecords || []).map(
          (i) =>
            new TableRow({
              children: [cell(i.partyLabel), cell(`${i.yearLabel} (${i.yearClassification})`), cell(i.status), cell(i.remarks || '—')],
            })
        ),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: L.loanDetailsTable }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell(L.natureOfLoan, { bold: true }),
            cell(L.loanAmount, { bold: true }),
            cell(L.emi, { bold: true }),
            cell(L.bank, { bold: true }),
            cell(L.remarks, { bold: true }),
          ],
        }),
        ...(d.existingLoans || []).map(
          (l) =>
            new TableRow({
              children: [cell(l.loanNature), cell(l.loanAmount), cell(l.emi), cell(l.bankName), cell(l.remarks || '—')],
            })
        ),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Linked Properties & Valuations' }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [cell(L.propertyDetails, { bold: true }), cell(L.cardValue, { bold: true }), cell(L.marketValue, { bold: true })],
        }),
        ...(d.linkedProperties || []).map(
          (p) =>
            new TableRow({
              children: [cell(`${p.propertyNumber} — ${p.description} (${p.parcelsSummary})`), cell(p.cardValue), cell(p.marketValue)],
            })
        ),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: L.promoterDetails }),
    new Paragraph({ text: d.promoterBorrowerDetails || '—' }),
    new Paragraph({ text: '' }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: L.natureOfLoanNarrative }),
    new Paragraph({ text: d.natureOfLoanNarrative || '—' }),
    new Paragraph({ text: '' }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${L.disclaimer} | Generated: ${formatIndianDate(generatedAt, { includeTime: true })} by ${generatedByName}`,
          size: 16,
          italics: true,
        }),
      ],
    }),
  ];

  return children;
}

export async function generateWordBuffer({
  snapshotData,
  orientation = 'portrait',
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

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation:
                orientation === 'landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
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
