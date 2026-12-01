import { formatDate, formatShort, formatStamp } from '@/lib/time';
import type { FieldId } from './policy';
import type { ShipmentState } from './state';

/** Sample data. Names, numbers and documents are illustrative, not live data. */
export const SHIPMENT = {
  reference: 'TT/00241',
  agreement: 'AG-2026-1187',
  invoiceNumber: 'INV-SW-26-3318',
  invoiceAmount: '€1,486.20',
  advanceRate: 0.9,
  invoiceAmountCents: 148_620,
  mrn: '26NLT1A9C4X07Q2RM5',
  origin: { city: 'Rotterdam', country: 'NL', coords: 'N 51.95° / E 4.05°' },
  destination: { city: 'Berlin', country: 'DE', coords: 'N 52.54° / E 13.20°' },
  distanceKm: 694,
  podFile: { name: 'POD_TT00241_signed.pdf', size: '412 KB' },
} as const;

export const euro = (cents: number): string =>
  `€${(cents / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The financed advance, rounded down to the cent. */
export const advanceCents = (): number =>
  Math.floor(SHIPMENT.invoiceAmountCents * SHIPMENT.advanceRate);

const STATIC: Partial<Record<FieldId, string>> = {
  shipper: 'Oostkade Trading B.V., Rotterdam',
  forwarder: 'Spreewerk Spedition GmbH, Berlin',
  carrier: 'Maasdelta Transport B.V., Barendrecht',
  consignee: 'Lindenhof Bodenbeläge GmbH, Berlin-Spandau',
  agreement: `${SHIPMENT.agreement} · FTL road, one 40 ft container`,
  deliveryTerms: 'DAP Berlin-Spandau (Incoterms® 2020)',
  paymentTerms: '30 days from accepted delivery',
  customerRate: `${SHIPMENT.invoiceAmount} net · freight €1,320.00, fuel 8.5% €112.20, T1 handling €54.00`,
  subcontractRate: '€1,148.00 net, all-in',
  goods: 'Bamboo flooring panels, 24 pallets, shipped from Ningbo (CN)',
  grossWeight: '18,420 kg',
  hsCode: '4418 73 90',
  customsValue: '€41,860.00, CIF Rotterdam',
  seal: 'OKTU 482913 6 · seal NL 0418827',
  collection: 'ECT Delta Terminal, Maasvlakte, Rotterdam (NL)',
  delivery: 'Brunsbütteler Damm, 13581 Berlin-Spandau (DE)',
  vehicle: 'Volvo FH 460 · BV-418-K · 40 ft chassis',
  driverContact: 'Piotr Nowak · +31 6 4128 7730',
};

/**
 * The value of a field in a given state, or null when it is not on the
 * record yet (a document not issued, an invoice not raised). Null is a
 * different thing from withheld: withheld is decided by the policy.
 */
export function fieldValue(field: FieldId, s: ShipmentState): string | null {
  switch (field) {
    case 'eta': {
      if (s.movement === 'arrived' || s.movement === 'delivered') {
        return `Arrived ${formatStamp(s.eta)}`;
      }
      const delay = s.delays.reduce((sum, d) => sum + d.minutes, 0);
      return delay > 0
        ? `${formatStamp(s.eta)} · revised, +${delay} min`
        : `${formatStamp(s.eta)} · on plan`;
    }
    case 'cmr':
      return s.collectedAt
        ? `CMR 0241-RTM · signed at collection, ${formatShort(s.collectedAt)}`
        : 'CMR 0241-RTM · issued, awaiting signature at collection';
    case 'transitDocument':
      return `T1 · MRN ${SHIPMENT.mrn} · ${
        s.customs === 'released' ? 'discharged' : s.customs === 'hold' ? 'on hold' : 'open'
      }`;
    case 'pod':
      return s.pod ? `${s.pod.name} · ${s.pod.size} · ${formatShort(s.pod.at)}` : null;
    case 'invoice': {
      if (s.receivable === 'none' || !s.invoiceDue) return null;
      const base = `${SHIPMENT.invoiceNumber} · ${SHIPMENT.invoiceAmount} · due ${formatDate(s.invoiceDue)}`;
      return s.receivable === 'financed' ? `${base} · financed, assignment notified` : base;
    }
    default:
      return STATIC[field] ?? null;
  }
}
