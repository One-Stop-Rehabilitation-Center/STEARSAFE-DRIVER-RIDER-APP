export type JobType = 'ride' | 'freight' | 'escort' | 'medical_courier' | 'food_delivery';
export type JobStatus =
  | 'awaiting_payment'
  | 'awaiting_approval'
  | 'requested'
  | 'accepted'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface Place {
  label: string;
  lat: number;
  lng: number;
}

export interface Job {
  id: string;
  type: JobType;
  status: JobStatus;
  riderId: string;
  riderName: string;
  /** Driver's position, shared with the rider only on the way to pickup. */
  driverLoc?: { lat: number; lng: number; accM: number | null; atMs: number } | null;
  /** When the rider answered "ready to ride STEARSafe". */
  riderReadyAtMs?: number;
  driverId: string | null;
  driverName?: string;
  driverVehicle?: string;
  driverPlate?: string;
  pickup: Place;
  dropoff: Place;
  miles: number;
  minutes: number;
  fareCents: number;
  driverEarningsCents: number;
  paymentStatus: 'unpaid' | 'paid' | 'refunded' | 'partially_refunded';
  acceptedAtMs?: number | null;
  arrivedAtMs?: number | null;
  /** Set when the trip was cancelled: who, why and any fee (shared/trip/cancellation.ts). */
  cancellation?: { by: 'rider' | 'driver_no_show' | 'group'; reason: string | null; feeCents: number; why: string } | null;
  checkoutUrl?: string;
  details: Record<string, unknown>;
  seatFeeCents?: number;
  /** Rider's per-trip insurance (part of fareCents) and the driver's share (taken out of their pay). */
  insuranceCents?: number;
  driverInsuranceCents?: number;
  /** Who pays the trip insurance: split (default), the driver (by choice) or the company billed for the ride. */
  insurancePayer?: 'split' | 'driver' | 'company';
  /** The rider's insurance share the driver chose to pay (refunded to the rider). */
  coveredByDriverCents?: number;
  /** STEARSafe booking fee ($2.99 from v2.17). */
  bookingFeeCents?: number;
  seatRequest?: { seat: 'infant' | 'convertible' | 'booster'; checkoutUrl: string };
  /** Set when the rider booked ahead; missing or null means "as soon as possible". */
  scheduledForMs?: number | null;
  createdAtMs: number;
  completedAtMs?: number;
  /** Airport, medical or escort job: opens first to the highest safety tier (patent claim 4). */
  priority?: boolean;
  requestedAtMs?: number;
  /** When the trip started (driver tapped Start trip). */
  inProgressAtMs?: number;
  /** GPS-measured trip miles (patent claim 3), used on the receipt when measured. */
  tripMiles?: number;
  milesMeasured?: boolean;
  /** Driver's picture, shown to the rider before pickup (Michigan law, MCL 257.2133). */
  driverPhoto?: string | null;
  driverRating?: number | null;
  messages?: { from: 'rider' | 'driver'; text: string; atMs: number; lang?: string; translated?: { lang: string; text: string } }[];
  rating?: { stars: number; compliments: string[]; comment: string; atMs: number };
  tip?: { cents: number; status: 'pending' | 'paid' };
  /** Shared ride: the other job in the car and the order of stops. */
  poolId?: string;
  poolStops?: { jobId: string; kind: 'pickup' | 'dropoff' }[];
  poolDiscountCents?: number;
  /** Already refunded to the rider (split fare shares, shared-ride discount). */
  refundedCents?: number;
  petFeeCents?: number;
  discountCents?: number;
  preferredDriverId?: string | null;
  driverCourtesy?: string[];
  /** Proof of delivery for courier and freight jobs. */
  delivery?: { receivedBy: string; atMs: number };
}

export interface Profile {
  name: string;
  phone: string;
  email: string;
  roles: { rider: boolean; driver: boolean };
  driverStatus?: 'pending' | 'approved' | 'suspended';
  requestedDriverTypes?: JobType[];
  approvedDriverTypes?: JobType[];
  identityVerified?: boolean;
  vehicle?: { make: string; model: string; color: string; plate: string; year?: number | null };
  /** Set by scripts/approve-partner.ts for insurer, lender and agency staff. */
  partnerOrgId?: string;
  /** Set by scripts/add-franchise.ts for franchise operators. */
  franchiseId?: string;
  /** Driver's profile photo (a small JPEG), shown to riders. */
  photo?: string;
  carSeats?: Partial<Record<'infant' | 'convertible' | 'booster', number>>;
  vehicleCheck?: { atMs: number; passed: boolean; problems: string[] };
  ageGroup?: 'adult' | 'teen';
  acceptsPets?: boolean;
  communityDiscount?: { on?: boolean };
  courtesyItems?: string[];
  /** Driver chose to pay the whole trip insurance on rides they accept. */
  payAllInsurance?: boolean;
  ratingSum?: number;
  ratingCount?: number;
}

export const JOB_TYPE_INFO: Record<JobType, { label: string; emoji: string; who: string }> = {
  ride: { label: 'Safe Ride', emoji: '🚗', who: 'Rideshare drivers' },
  freight: { label: 'Long-Haul Freight', emoji: '🚛', who: 'Truck drivers (CDL)' },
  escort: { label: 'Escort / Pilot Car', emoji: '🚨', who: 'Escort & pilot car drivers' },
  medical_courier: { label: 'Medical Courier', emoji: '🩺', who: 'Medical couriers' },
  food_delivery: { label: 'Food Delivery', emoji: '🍦', who: 'Food delivery from Verified Vendors' },
};

export const STATUS_TEXT: Record<JobStatus, string> = {
  awaiting_payment: 'Waiting for payment',
  awaiting_approval: 'Waiting for a group admin’s OK',
  requested: 'Finding a driver',
  accepted: 'Driver on the way',
  arrived: 'Driver has arrived',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** e.g. "Thu, Dec 10, 3:30 PM" in the person's own time zone. */
export function whenText(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** A booked-ahead trip whose pickup is more than an hour away: shown as "upcoming", not as the current trip. */
export function isLaterScheduled(job: Job, now = Date.now()): boolean {
  return (
    !!job.scheduledForMs &&
    job.scheduledForMs - now > 60 * 60 * 1000 &&
    ['awaiting_payment', 'awaiting_approval', 'requested', 'accepted'].includes(job.status)
  );
}
